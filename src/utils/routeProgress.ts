import type { Route } from "../types/routes.ts";
import type { RouteProgressSummary } from "../types/driver.ts";

/**
 * Retorna a lista deduplicada de IDs de serviços vinculados à rota
 * (ponto de início, paradas intermediárias e ponto de término).
 */
export const getUniqueRouteServiceIds = (
  route: Pick<
    Route,
    | "start_location_type"
    | "start_location_reference"
    | "end_location_type"
    | "end_location_reference"
    | "route_stops"
  >
): string[] => {
  const uniqueIds = new Set<string>();

  if (route.start_location_type === "service" && route.start_location_reference) {
    uniqueIds.add(route.start_location_reference);
  }

  for (const stop of route.route_stops || []) {
    if (stop?.service_id) {
      uniqueIds.add(stop.service_id);
    }
  }

  if (route.end_location_type === "service" && route.end_location_reference) {
    uniqueIds.add(route.end_location_reference);
  }

  return Array.from(uniqueIds);
};

/**
 * Fallback imediato calculado a partir das paradas já carregadas na listagem
 * enquanto o endpoint detalhado de progresso está sendo buscado ou atualizado.
 */
export const computeLocalRouteProgress = (route: Route): RouteProgressSummary | undefined => {
  const uniqueIds = getUniqueRouteServiceIds(route);
  const statusByServiceId = new Map<string, string>();
  let lastUpdatedAt: string | null = route.updated_at || null;

  for (const stop of route.route_stops || []) {
    if (stop?.service_id && stop.service?.status) {
      statusByServiceId.set(stop.service_id, stop.service.status);
    }
    const candidates = [stop?.service?.completed_at, stop?.service?.updated_at].filter(
      (v): v is string => Boolean(v)
    );
    for (const ts of candidates) {
      if (!lastUpdatedAt || new Date(ts) > new Date(lastUpdatedAt)) {
        lastUpdatedAt = ts;
      }
    }
  }

  if (statusByServiceId.size === 0) return undefined;

  const trackedIds = uniqueIds.filter((id) => statusByServiceId.has(id));
  const idsToCount = trackedIds.length > 0 ? trackedIds : Array.from(statusByServiceId.keys());

  let completed = 0;
  let failed = 0;
  let inTransit = 0;
  let notStarted = 0;

  for (const svcId of idsToCount) {
    const status = statusByServiceId.get(svcId);
    if (status === "completed") completed++;
    else if (status === "cancelled") failed++;
    else if (status === "in-transit") inTransit++;
    else notStarted++;
  }

  const total = idsToCount.length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const rawFailedPercent = total > 0 ? Math.round((failed / total) * 100) : 0;
  const failedPercent = Math.min(Math.max(0, 100 - percent), rawFailedPercent);
  const treatedPercent = total > 0 ? Math.round(((completed + failed) / total) * 100) : 0;

  return {
    total,
    completed,
    failed,
    in_transit: inTransit,
    pending: notStarted + inTransit,
    not_started: notStarted,
    proofs_count: 0,
    last_updated_at: lastUpdatedAt,
    percent,
    failed_percent: failedPercent,
    treated_percent: treatedPercent,
    active_token: null,
  };
};

/**
 * Seleciona o resumo efetivo da rota, impedindo que uma resposta degradada
 * (`total === 0`) sobrescreva um cálculo local válido com paradas conhecidas.
 */
export const selectEffectiveRouteProgress = (
  apiProgress?: RouteProgressSummary | null,
  localProgress?: RouteProgressSummary | null
): RouteProgressSummary | undefined => {
  if (!apiProgress) return localProgress ?? undefined;
  if (apiProgress.total === 0 && localProgress && localProgress.total > 0) {
    return localProgress;
  }
  return apiProgress;
};

export const getProgressBarSegments = (progress: {
  percent?: number | null;
  failed_percent?: number | null;
  failed?: number | null;
  total?: number | null;
}): { completedPct: number; failedPct: number } => {
  const rawCompleted = Number(progress.percent ?? 0);
  const completedPct = Number.isFinite(rawCompleted)
    ? Math.max(0, Math.min(100, rawCompleted))
    : 0;

  let rawFailed =
    progress.failed_percent !== undefined && progress.failed_percent !== null
      ? Number(progress.failed_percent)
      : progress.total && progress.total > 0
      ? Math.round(((progress.failed || 0) / progress.total) * 100)
      : 0;

  if (!Number.isFinite(rawFailed) || rawFailed < 0) rawFailed = 0;
  const failedPct = Math.min(100 - completedPct, rawFailed);

  return { completedPct, failedPct };
};
