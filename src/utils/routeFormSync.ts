import type { Service } from "@/types/routes";

export type RouteLocationType = "operational_base" | "service";

export interface RawRouteStopWithService {
  sequence_number?: number | null;
  service?: Service | null;
}

export interface RouteFormInitialData {
  id?: string;
  name?: string | null;
  agent_id?: string | null;
  agent_alias?: string | null;
  start_time?: string | null;
  start_location_type?: RouteLocationType | null;
  start_location_reference?: string | null;
  end_location_type?: RouteLocationType | null;
  end_location_reference?: string | null;
  updated_at?: string | null;
  status?: string | null;
  route_stops?: RawRouteStopWithService[] | null;
  start_service?: Service | null;
  end_service?: Service | null;
}

export interface RouteFormSnapshot {
  name: string;
  agentId: string;
  agentAlias: string;
  startTimeIso: string;
  startLocationType: RouteLocationType;
  selectedStartService: string;
  endLocationType: RouteLocationType;
  selectedEndService: string;
  stopIds: string[];
}

const normalizeIsoTimestamp = (value?: string | null): string => {
  if (!value) return "";
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : value;
};

/**
 * Ordena paradas intermediárias por sequence_number, remove nulas/duplicadas
 * e descarta serviços cancelados.
 */
export const filterAndSortRouteStops = (
  routeStops?: RawRouteStopWithService[] | null
): Service[] => {
  if (!routeStops || routeStops.length === 0) return [];

  const sorted = [...routeStops].sort(
    (a, b) =>
      (a.sequence_number ?? Number.MAX_SAFE_INTEGER) -
      (b.sequence_number ?? Number.MAX_SAFE_INTEGER)
  );

  const seen = new Set<string>();
  const result: Service[] = [];

  for (const item of sorted) {
    const svc = item?.service;
    if (!svc || !svc.id || svc.status === "cancelled") continue;
    if (seen.has(svc.id)) continue;
    seen.add(svc.id);
    result.push(svc);
  }

  return result;
};

export const buildEmptyRouteFormSnapshot = (): RouteFormSnapshot => ({
  name: "",
  agentId: "",
  agentAlias: "",
  startTimeIso: "",
  startLocationType: "operational_base",
  selectedStartService: "",
  endLocationType: "operational_base",
  selectedEndService: "",
  stopIds: [],
});

export const buildRouteFormSnapshotFromRoute = (
  route?: RouteFormInitialData | null
): RouteFormSnapshot => {
  if (!route) return buildEmptyRouteFormSnapshot();

  const startType: RouteLocationType =
    route.start_location_type === "service" ? "service" : "operational_base";
  const endType: RouteLocationType =
    route.end_location_type === "service" ? "service" : "operational_base";

  const startServiceCancelled = route.start_service?.status === "cancelled";
  const endServiceCancelled = route.end_service?.status === "cancelled";

  const effectiveStartType: RouteLocationType =
    startType === "service" && !startServiceCancelled ? "service" : "operational_base";
  const effectiveEndType: RouteLocationType =
    endType === "service" && !endServiceCancelled ? "service" : "operational_base";

  return {
    name: route.name ?? "",
    agentId: route.agent_id ?? "",
    agentAlias: route.agent_alias ?? "",
    startTimeIso: normalizeIsoTimestamp(route.start_time),
    startLocationType: effectiveStartType,
    selectedStartService:
      effectiveStartType === "service" ? route.start_location_reference ?? "" : "",
    endLocationType: effectiveEndType,
    selectedEndService:
      effectiveEndType === "service" ? route.end_location_reference ?? "" : "",
    stopIds: filterAndSortRouteStops(route.route_stops).map((s) => s.id),
  };
};

export const isRouteFormDirty = (
  current: RouteFormSnapshot,
  baseline: RouteFormSnapshot
): boolean => {
  if (
    current.name !== baseline.name ||
    current.agentId !== baseline.agentId ||
    current.agentAlias !== baseline.agentAlias ||
    current.startTimeIso !== baseline.startTimeIso ||
    current.startLocationType !== baseline.startLocationType ||
    current.selectedStartService !== baseline.selectedStartService ||
    current.endLocationType !== baseline.endLocationType ||
    current.selectedEndService !== baseline.selectedEndService
  ) {
    return true;
  }

  if (current.stopIds.length !== baseline.stopIds.length) {
    return true;
  }

  for (let i = 0; i < current.stopIds.length; i++) {
    if (current.stopIds[i] !== baseline.stopIds[i]) {
      return true;
    }
  }

  return false;
};

/**
 * Compara versões updated_at com tolerância de milissegundos para evitar
 * falsos positivos de formato PostgreSQL vs JS ISO.
 */
export const hasRemoteRouteConflict = (
  baselineUpdatedAt?: string | null,
  remoteUpdatedAt?: string | null
): boolean => {
  if (!baselineUpdatedAt && !remoteUpdatedAt) return false;
  if (!baselineUpdatedAt || !remoteUpdatedAt) {
    return (baselineUpdatedAt ?? null) !== (remoteUpdatedAt ?? null);
  }

  const baseMs = Date.parse(baselineUpdatedAt);
  const remoteMs = Date.parse(remoteUpdatedAt);

  if (Number.isFinite(baseMs) && Number.isFinite(remoteMs)) {
    return baseMs !== remoteMs;
  }

  return baselineUpdatedAt !== remoteUpdatedAt;
};

/**
 * Sincroniza metadados/status de paradas já selecionadas em um rascunho em
 * andamento sem sobrescrever a ordem nem reintroduzir paradas removidas.
 * Remove paradas caso tenham sido canceladas no servidor (ou removidas da pool
 * disponível em modo de criação).
 */
export const reconcileStopsWithFreshData = (
  currentStops: Service[],
  freshPool: Service[] = [],
  remoteRouteStops: Service[] = [],
  options: { dropMissingFromPool?: boolean } = {}
): { stops: Service[]; changed: boolean; droppedCount: number } => {
  if (currentStops.length === 0) {
    return { stops: currentStops, changed: false, droppedCount: 0 };
  }

  const freshMap = new Map<string, Service>();
  for (const svc of remoteRouteStops) {
    if (svc?.id) freshMap.set(svc.id, svc);
  }
  for (const svc of freshPool) {
    if (svc?.id) freshMap.set(svc.id, svc);
  }

  if (freshMap.size === 0 && !options.dropMissingFromPool) {
    return { stops: currentStops, changed: false, droppedCount: 0 };
  }

  let changed = false;
  let droppedCount = 0;
  const nextStops: Service[] = [];

  for (const stop of currentStops) {
    const updated = freshMap.get(stop.id);
    if (!updated) {
      if (options.dropMissingFromPool) {
        changed = true;
        droppedCount++;
        continue;
      }
      nextStops.push(stop);
      continue;
    }

    if (updated.status === "cancelled") {
      changed = true;
      droppedCount++;
      continue;
    }

    if (
      updated.status !== stop.status ||
      updated.observations !== stop.observations ||
      updated.address !== stop.address ||
      updated.customer_name !== stop.customer_name ||
      updated.time_window !== stop.time_window
    ) {
      changed = true;
      nextStops.push(updated);
    } else {
      nextStops.push(stop);
    }
  }

  return {
    stops: changed ? nextStops : currentStops,
    changed,
    droppedCount,
  };
};
