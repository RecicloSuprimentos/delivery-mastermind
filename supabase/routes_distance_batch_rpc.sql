-- =============================================================================
-- Migration: RPC em lote para eliminar N+1 queries de calculate_route_distance
-- na listagem /routes.
--
-- ORDEM DE DEPLOY EM PRODUÇÃO:
--   1. Execute este script no SQL Editor do Supabase Studio
--      (https://supabase.mgbase.com.br) antes de subir o frontend.
--   2. Faça o build/deploy do frontend em seguida.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.calculate_routes_distance_batch(
  p_route_ids uuid[]
)
RETURNS TABLE (
  route_id uuid,
  total_distance numeric,
  total_duration interval
)
LANGUAGE sql
SECURITY INVOKER
AS $$
  SELECT
    u.route_id,
    COALESCE(d.total_distance, 0)::numeric AS total_distance,
    COALESCE(d.total_duration, '00:00:00'::interval) AS total_duration
  FROM UNNEST(COALESCE(p_route_ids, ARRAY[]::uuid[])) AS u(route_id)
  LEFT JOIN LATERAL public.calculate_route_distance(u.route_id) AS d ON TRUE;
$$;

GRANT EXECUTE ON FUNCTION public.calculate_routes_distance_batch(uuid[]) TO PUBLIC, anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
