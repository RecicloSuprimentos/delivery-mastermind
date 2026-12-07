-- =============================================================================
-- Migration/Backfill: Sincronizar services.agent_id com a rota associada
-- Execute no SQL Editor do Supabase Studio (https://supabase.mgbase.com.br)
-- =============================================================================

-- 1. Serviços vinculados via route_stops (usa a rota mais recente caso haja histórico)
WITH latest_route_for_service AS (
  SELECT DISTINCT ON (rs.service_id)
    rs.service_id,
    r.agent_id
  FROM public.route_stops rs
  JOIN public.routes r ON r.id = rs.route_id
  WHERE r.agent_id IS NOT NULL
    AND r.status <> 'cancelled'
  ORDER BY rs.service_id, r.created_at DESC
)
UPDATE public.services s
SET agent_id = l.agent_id
FROM latest_route_for_service l
WHERE s.id = l.service_id
  AND s.agent_id IS NULL;

-- 2. Serviços vinculados apenas como ponto de início/fim da rota
UPDATE public.services s
SET agent_id = r.agent_id
FROM public.routes r
WHERE r.agent_id IS NOT NULL
  AND r.status <> 'cancelled'
  AND s.agent_id IS NULL
  AND (
    (r.start_location_type = 'service' AND r.start_location_reference = s.id)
    OR (r.end_location_type = 'service' AND r.end_location_reference = s.id)
  );

-- 3. Limpar agent_id de serviços que estão como 'not-assigned'
UPDATE public.services
SET agent_id = NULL
WHERE status = 'not-assigned'
  AND agent_id IS NOT NULL;
