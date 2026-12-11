-- =============================================================================
-- Migration: Transações atômicas para criação/edição de rotas, cancelamento com
-- liberação de serviços e cancelamento de serviço com limpeza de paradas.
--
-- ORDEM DE DEPLOY EM PRODUÇÃO:
--   1. Execute este script no SQL Editor do Supabase Studio
--      (https://supabase.mgbase.com.br) ANTES de subir o novo frontend.
--   2. Faça o build/deploy do frontend em seguida.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Criar ou atualizar rota atomicamente com lock otimista (updated_at)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.save_route_atomic(
  p_route_id uuid DEFAULT NULL,
  p_expected_updated_at timestamptz DEFAULT NULL,
  p_name text DEFAULT NULL,
  p_agent_id uuid DEFAULT NULL,
  p_agent_alias text DEFAULT NULL,
  p_start_time timestamptz DEFAULT NULL,
  p_start_location_type public.location_type DEFAULT 'operational_base',
  p_start_location_reference uuid DEFAULT NULL,
  p_end_location_type public.location_type DEFAULT 'operational_base',
  p_end_location_reference uuid DEFAULT NULL,
  p_total_distance numeric DEFAULT NULL,
  p_total_duration numeric DEFAULT NULL,
  p_stop_service_ids uuid[] DEFAULT ARRAY[]::uuid[]
)
RETURNS public.routes
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_clean_name text;
  v_clean_alias text;
  v_clean_stop_ids uuid[] := ARRAY[]::uuid[];
  v_new_service_ids uuid[] := ARRAY[]::uuid[];
  v_old_service_ids uuid[] := ARRAY[]::uuid[];
  v_removed_ids uuid[] := ARRAY[]::uuid[];
  v_added_ids uuid[] := ARRAY[]::uuid[];
  v_remaining_ids uuid[] := ARRAY[]::uuid[];
  v_old_route public.routes%ROWTYPE;
  v_result_route public.routes%ROWTYPE;
  v_is_in_progress boolean := false;
  v_duration_int integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Sessão autenticada obrigatória.' USING ERRCODE = '42501';
  END IF;

  v_clean_name := NULLIF(btrim(COALESCE(p_name, '')), '');
  v_clean_alias := NULLIF(btrim(COALESCE(p_agent_alias, '')), '');
  v_duration_int := CASE
    WHEN p_total_duration IS NULL THEN NULL
    ELSE ROUND(p_total_duration)::integer
  END;

  IF v_clean_name IS NULL THEN
    RAISE EXCEPTION 'INVALID_INPUT: Nome da rota é obrigatório.' USING ERRCODE = '22023';
  END IF;

  IF p_agent_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_INPUT: Agente responsável é obrigatório.' USING ERRCODE = '22023';
  END IF;

  IF p_start_time IS NULL THEN
    RAISE EXCEPTION 'INVALID_INPUT: Data/horário de início é obrigatório.' USING ERRCODE = '22023';
  END IF;

  IF p_start_location_reference IS NULL OR p_end_location_reference IS NULL THEN
    RAISE EXCEPTION 'INVALID_INPUT: Referência de início e término é obrigatória.' USING ERRCODE = '22023';
  END IF;

  -- Preserva a ordem das paradas removendo duplicatas e garantindo exclusividade com Início/Término
  SELECT COALESCE(ARRAY_AGG(t.service_id ORDER BY t.first_ord), ARRAY[]::uuid[])
  INTO v_clean_stop_ids
  FROM (
    SELECT u.service_id, MIN(u.ord) AS first_ord
    FROM UNNEST(COALESCE(p_stop_service_ids, ARRAY[]::uuid[])) WITH ORDINALITY AS u(service_id, ord)
    WHERE u.service_id IS NOT NULL
      AND (p_start_location_type <> 'service' OR u.service_id <> p_start_location_reference)
      AND (p_end_location_type <> 'service' OR u.service_id <> p_end_location_reference)
    GROUP BY u.service_id
  ) t;

  -- Conjunto completo de serviços associados à nova configuração da rota
  SELECT COALESCE(ARRAY_AGG(DISTINCT x.service_id), ARRAY[]::uuid[])
  INTO v_new_service_ids
  FROM (
    SELECT UNNEST(v_clean_stop_ids) AS service_id
    UNION ALL
    SELECT p_start_location_reference WHERE p_start_location_type = 'service'
    UNION ALL
    SELECT p_end_location_reference WHERE p_end_location_type = 'service'
  ) x
  WHERE x.service_id IS NOT NULL;

  IF COALESCE(array_length(v_new_service_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'INVALID_INPUT: A rota precisa ter ao menos um serviço.' USING ERRCODE = '22023';
  END IF;

  IF p_route_id IS NOT NULL THEN
    -- Trava linha da rota para evitar corrida entre dois administradores
    SELECT *
    INTO v_old_route
    FROM public.routes
    WHERE id = p_route_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'ROUTE_NOT_FOUND: Rota não encontrada.' USING ERRCODE = 'P0002';
    END IF;

    IF v_old_route.status IN ('completed', 'cancelled') THEN
      RAISE EXCEPTION 'ROUTE_LOCKED: Não é possível editar uma rota finalizada ou cancelada.' USING ERRCODE = '22023';
    END IF;

    -- Lock otimista: impede sobrescrita silenciosa caso outro usuário/entregador tenha alterado a rota
    IF p_expected_updated_at IS NOT NULL
       AND v_old_route.updated_at IS NOT NULL
       AND date_trunc('milliseconds', v_old_route.updated_at) <> date_trunc('milliseconds', p_expected_updated_at) THEN
      RAISE EXCEPTION 'ROUTE_CONFLICT: Esta rota foi alterada por outro operador ou entregador enquanto você editava. Recarregue os dados antes de salvar.' USING ERRCODE = '40001';
    END IF;

    -- Coleta todos os serviços atualmente vinculados à rota no banco
    SELECT COALESCE(ARRAY_AGG(DISTINCT x.service_id), ARRAY[]::uuid[])
    INTO v_old_service_ids
    FROM (
      SELECT rs.service_id
      FROM public.route_stops rs
      WHERE rs.route_id = p_route_id
      UNION ALL
      SELECT v_old_route.start_location_reference WHERE v_old_route.start_location_type = 'service'
      UNION ALL
      SELECT v_old_route.end_location_reference WHERE v_old_route.end_location_type = 'service'
    ) x
    WHERE x.service_id IS NOT NULL;

    -- Verifica se a rota já possui serviços em trânsito ou concluídos
    SELECT EXISTS (
      SELECT 1
      FROM public.services s
      WHERE s.id = ANY(v_old_service_ids)
        AND s.status IN ('in-transit', 'completed')
    )
    INTO v_is_in_progress;

    SELECT COALESCE(ARRAY_AGG(id), ARRAY[]::uuid[])
    INTO v_removed_ids
    FROM UNNEST(v_old_service_ids) AS id
    WHERE NOT (id = ANY(v_new_service_ids));

    SELECT COALESCE(ARRAY_AGG(id), ARRAY[]::uuid[])
    INTO v_added_ids
    FROM UNNEST(v_new_service_ids) AS id
    WHERE NOT (id = ANY(v_old_service_ids));

    SELECT COALESCE(ARRAY_AGG(id), ARRAY[]::uuid[])
    INTO v_remaining_ids
    FROM UNNEST(v_new_service_ids) AS id
    WHERE id = ANY(v_old_service_ids);

    -- Impede remoção de parada já em trânsito ou concluída em campo
    IF COALESCE(array_length(v_removed_ids, 1), 0) > 0 AND EXISTS (
      SELECT 1
      FROM public.services s
      WHERE s.id = ANY(v_removed_ids)
        AND s.status IN ('in-transit', 'completed')
    ) THEN
      RAISE EXCEPTION 'ROUTE_CONFLICT: Uma ou mais paradas removidas já estão em trânsito ou foram concluídas em campo. Recarregue a rota.' USING ERRCODE = '40001';
    END IF;

    -- Impede inclusão de serviço cancelado ou recém-alocado em outra rota
    IF COALESCE(array_length(v_added_ids, 1), 0) > 0 AND EXISTS (
      SELECT 1
      FROM public.services s
      WHERE s.id = ANY(v_added_ids)
        AND s.status IS DISTINCT FROM 'not-assigned'
    ) THEN
      RAISE EXCEPTION 'SERVICE_UNAVAILABLE: Um ou mais serviços adicionados foram cancelados ou alocados em outra rota. Recarregue a lista de serviços.' USING ERRCODE = '40001';
    END IF;

    -- Atualiza cabeçalho preservando status operacional existente (assigned / accepted / in-progress)
    UPDATE public.routes
    SET
      name = v_clean_name,
      agent_id = p_agent_id,
      agent_alias = v_clean_alias,
      start_time = p_start_time,
      start_location_type = p_start_location_type,
      start_location_reference = p_start_location_reference,
      end_location_type = p_end_location_type,
      end_location_reference = p_end_location_reference,
      total_distance = p_total_distance,
      total_duration = v_duration_int,
      updated_at = now()
    WHERE id = p_route_id
    RETURNING * INTO v_result_route;

    -- Substitui sequência de paradas na mesma transação
    DELETE FROM public.route_stops WHERE route_id = p_route_id;

    IF COALESCE(array_length(v_clean_stop_ids, 1), 0) > 0 THEN
      INSERT INTO public.route_stops (route_id, service_id, sequence_number)
      SELECT p_route_id, u.service_id, u.seq::integer
      FROM UNNEST(v_clean_stop_ids) WITH ORDINALITY AS u(service_id, seq);
    END IF;

    -- Libera serviços removidos
    IF COALESCE(array_length(v_removed_ids, 1), 0) > 0 THEN
      UPDATE public.services
      SET
        status = 'not-assigned',
        agent_id = NULL,
        updated_at = now()
      WHERE id = ANY(v_removed_ids)
        AND status NOT IN ('completed', 'cancelled');
    END IF;

    -- Atribui serviços adicionados
    IF COALESCE(array_length(v_added_ids, 1), 0) > 0 THEN
      UPDATE public.services
      SET
        status = CASE WHEN v_is_in_progress THEN 'accepted' ELSE 'assigned' END,
        agent_id = p_agent_id,
        updated_at = now()
      WHERE id = ANY(v_added_ids);
    END IF;

    -- Sincroniza agent_id nos serviços mantidos quando o agente muda
    IF v_old_route.agent_id IS DISTINCT FROM p_agent_id
       AND COALESCE(array_length(v_remaining_ids, 1), 0) > 0 THEN
      UPDATE public.services
      SET
        agent_id = p_agent_id,
        updated_at = now()
      WHERE id = ANY(v_remaining_ids);
    END IF;

    RETURN v_result_route;
  ELSE
    -- Modo Criação: valida que todos os serviços escolhidos ainda estão livres
    IF EXISTS (
      SELECT 1
      FROM public.services s
      WHERE s.id = ANY(v_new_service_ids)
        AND s.status IS DISTINCT FROM 'not-assigned'
    ) THEN
      RAISE EXCEPTION 'SERVICE_UNAVAILABLE: Um ou mais serviços selecionados foram cancelados ou já pertencem a outra rota. Recarregue os serviços disponíveis.' USING ERRCODE = '40001';
    END IF;

    INSERT INTO public.routes (
      name,
      agent_id,
      agent_alias,
      start_time,
      start_location_type,
      start_location_reference,
      end_location_type,
      end_location_reference,
      total_distance,
      total_duration,
      status,
      updated_at
    )
    VALUES (
      v_clean_name,
      p_agent_id,
      v_clean_alias,
      p_start_time,
      p_start_location_type,
      p_start_location_reference,
      p_end_location_type,
      p_end_location_reference,
      p_total_distance,
      v_duration_int,
      'assigned',
      now()
    )
    RETURNING * INTO v_result_route;

    IF COALESCE(array_length(v_clean_stop_ids, 1), 0) > 0 THEN
      INSERT INTO public.route_stops (route_id, service_id, sequence_number)
      SELECT v_result_route.id, u.service_id, u.seq::integer
      FROM UNNEST(v_clean_stop_ids) WITH ORDINALITY AS u(service_id, seq);
    END IF;

    UPDATE public.services
    SET
      status = 'assigned',
      agent_id = p_agent_id,
      updated_at = now()
    WHERE id = ANY(v_new_service_ids);

    RETURN v_result_route;
  END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Cancelar rota liberando serviços pendentes atomicamente
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_route_release_services(
  p_route_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_route public.routes%ROWTYPE;
  v_service_ids uuid[] := ARRAY[]::uuid[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Sessão autenticada obrigatória.' USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_route
  FROM public.routes
  WHERE id = p_route_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ROUTE_NOT_FOUND: Rota não encontrada.' USING ERRCODE = 'P0002';
  END IF;

  IF v_route.status = 'completed' THEN
    RAISE EXCEPTION 'ROUTE_LOCKED: Não é possível cancelar uma rota já finalizada.' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(ARRAY_AGG(DISTINCT x.service_id), ARRAY[]::uuid[])
  INTO v_service_ids
  FROM (
    SELECT rs.service_id
    FROM public.route_stops rs
    WHERE rs.route_id = p_route_id
    UNION ALL
    SELECT v_route.start_location_reference WHERE v_route.start_location_type = 'service'
    UNION ALL
    SELECT v_route.end_location_reference WHERE v_route.end_location_type = 'service'
  ) x
  WHERE x.service_id IS NOT NULL;

  IF COALESCE(array_length(v_service_ids, 1), 0) > 0 THEN
    UPDATE public.services
    SET
      status = 'not-assigned',
      agent_id = NULL,
      updated_at = now()
    WHERE id = ANY(v_service_ids)
      AND status NOT IN ('completed', 'cancelled');
  END IF;

  DELETE FROM public.route_stops WHERE route_id = p_route_id;

  UPDATE public.routes
  SET
    status = 'cancelled',
    updated_at = now()
  WHERE id = p_route_id;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Cancelar serviço removendo vínculos órfãos em rotas e reordenando paradas
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_service_atomic(
  p_service_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_affected_route_ids uuid[] := ARRAY[]::uuid[];
  v_base_id uuid;
  v_route_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Sessão autenticada obrigatória.' USING ERRCODE = '42501';
  END IF;

  SELECT id INTO v_base_id FROM public.system_settings LIMIT 1;

  SELECT COALESCE(ARRAY_AGG(DISTINCT r_id), ARRAY[]::uuid[])
  INTO v_affected_route_ids
  FROM (
    SELECT rs.route_id AS r_id
    FROM public.route_stops rs
    WHERE rs.service_id = p_service_id
    UNION ALL
    SELECT r.id AS r_id
    FROM public.routes r
    WHERE r.status NOT IN ('completed', 'cancelled')
      AND (
        (r.start_location_type = 'service' AND r.start_location_reference = p_service_id)
        OR (r.end_location_type = 'service' AND r.end_location_reference = p_service_id)
      )
  ) affected
  WHERE r_id IS NOT NULL;

  UPDATE public.services
  SET
    status = 'cancelled',
    agent_id = NULL,
    updated_at = now()
  WHERE id = p_service_id;

  DELETE FROM public.route_stops WHERE service_id = p_service_id;

  -- Reordena sequência das paradas restantes nas rotas afetadas e atualiza updated_at
  IF COALESCE(array_length(v_affected_route_ids, 1), 0) > 0 THEN
    FOREACH v_route_id IN ARRAY v_affected_route_ids LOOP
      WITH ordered AS (
        SELECT id, ROW_NUMBER() OVER (ORDER BY sequence_number ASC, created_at ASC) AS new_seq
        FROM public.route_stops
        WHERE route_id = v_route_id
      )
      UPDATE public.route_stops rs
      SET sequence_number = ordered.new_seq
      FROM ordered
      WHERE rs.id = ordered.id;

      IF v_base_id IS NOT NULL THEN
        UPDATE public.routes
        SET
          start_location_type = CASE
            WHEN start_location_type = 'service' AND start_location_reference = p_service_id THEN 'operational_base'::public.location_type
            ELSE start_location_type
          END,
          start_location_reference = CASE
            WHEN start_location_type = 'service' AND start_location_reference = p_service_id THEN v_base_id
            ELSE start_location_reference
          END,
          end_location_type = CASE
            WHEN end_location_type = 'service' AND end_location_reference = p_service_id THEN 'operational_base'::public.location_type
            ELSE end_location_type
          END,
          end_location_reference = CASE
            WHEN end_location_type = 'service' AND end_location_reference = p_service_id THEN v_base_id
            ELSE end_location_reference
          END,
          updated_at = now()
        WHERE id = v_route_id;
      ELSE
        UPDATE public.routes
        SET updated_at = now()
        WHERE id = v_route_id;
      END IF;
    END LOOP;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.save_route_atomic(uuid, timestamptz, text, uuid, text, timestamptz, public.location_type, uuid, public.location_type, uuid, numeric, numeric, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_route_atomic(uuid, timestamptz, text, uuid, text, timestamptz, public.location_type, uuid, public.location_type, uuid, numeric, numeric, uuid[]) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_route_release_services(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_route_release_services(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_service_atomic(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_service_atomic(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
