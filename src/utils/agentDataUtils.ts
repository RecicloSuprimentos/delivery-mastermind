import { format, isValid, parseISO } from "date-fns";
import type {
  MonitoredRoute,
  MonitoredStop,
  RealtimeRouteTab,
} from "@/types/monitoring";
import type { RouteProgressSummary } from "@/types/driver";
import {
  computeLocalRouteProgress,
  selectEffectiveRouteProgress,
} from "@/utils/routeProgress";
import { formatAgentDisplay } from "@/utils/agentDisplay";

export interface RawMonitoringService {
  id: string;
  service_id?: string | null;
  type?: string | null;
  customer_name?: string | null;
  address?: string | null;
  time_window?: string | null;
  status?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  completed_at?: string | null;
  updated_at?: string | null;
  completion_details?: {
    completedAt?: string | null;
  } | null;
  failure_details?: {
    completedAt?: string | null;
  } | null;
}

export interface RawMonitoringStop {
  id: string;
  service_id?: string | null;
  sequence_number?: number | null;
  estimated_arrival_time?: string | null;
  estimated_departure_time?: string | null;
  service?: RawMonitoringService | null;
}

export interface RawMonitoringRoute {
  id: string;
  name: string;
  status?: string | null;
  start_time: string;
  updated_at?: string | null;
  agent_id?: string | null;
  agent_alias?: string | null;
  start_location_type?: string | null;
  start_location_reference?: string | null;
  end_location_type?: string | null;
  end_location_reference?: string | null;
  agent?: { name?: string | null } | null;
  route_stops?: RawMonitoringStop[] | null;
}

function formatShortTime(iso?: string | null): string {
  if (!iso) return "";
  try {
    const parsed = parseISO(iso);
    return isValid(parsed) ? format(parsed, "HH:mm") : "";
  } catch {
    return "";
  }
}

/**
 * Monta a lista deduplicada e ordenada de paradas de uma rota, incluindo
 * serviços configurados diretamente como início/término fora de `route_stops`.
 */
export function buildRouteStops(
  route: RawMonitoringRoute,
  boundaryServicesMap: Map<string, RawMonitoringService>
): MonitoredStop[] {
  const orderedRawStops = [...(route.route_stops || [])].sort(
    (a, b) => Number(a.sequence_number ?? 0) - Number(b.sequence_number ?? 0)
  );

  const combined: Array<{
    id: string;
    service: RawMonitoringService;
    estimatedArrival?: string | null;
    positionLabel?: string | null;
  }> = [];
  const seenServiceIds = new Set<string>();

  if (
    route.start_location_type === "service" &&
    route.start_location_reference
  ) {
    const startSvc = boundaryServicesMap.get(route.start_location_reference);
    if (startSvc && !seenServiceIds.has(startSvc.id)) {
      seenServiceIds.add(startSvc.id);
      combined.push({
        id: `start-${startSvc.id}`,
        service: startSvc,
        positionLabel: "INÍCIO",
      });
    }
  }

  for (const stop of orderedRawStops) {
    const svc = stop.service;
    if (!svc?.id || seenServiceIds.has(svc.id)) continue;
    seenServiceIds.add(svc.id);
    combined.push({
      id: stop.id,
      service: svc,
      estimatedArrival: stop.estimated_arrival_time,
    });
  }

  if (route.end_location_type === "service" && route.end_location_reference) {
    const endSvc = boundaryServicesMap.get(route.end_location_reference);
    if (endSvc && !seenServiceIds.has(endSvc.id)) {
      seenServiceIds.add(endSvc.id);
      combined.push({
        id: `end-${endSvc.id}`,
        service: endSvc,
        positionLabel: "FIM",
      });
    }
  }

  const hasExplicitInTransit = combined.some(
    (item) => item.service.status === "in-transit"
  );
  let assignedFirstPendingAsCurrent = false;
  let completionCounter = 0;

  return combined.map((item, index) => {
    const rawStatus = item.service.status || "assigned";
    const isCompleted = rawStatus === "completed";
    const isCancelled = rawStatus === "cancelled";
    const isFinalized = isCompleted || isCancelled;

    if (isFinalized) {
      completionCounter++;
    }

    let uiStatus: MonitoredStop["status"] = "pending";
    if (isCompleted) {
      uiStatus = "completed";
    } else if (isCancelled) {
      uiStatus = "cancelled";
    } else if (rawStatus === "in-transit") {
      uiStatus = "current";
    } else if (
      !hasExplicitInTransit &&
      !assignedFirstPendingAsCurrent &&
      route.status === "in-progress"
    ) {
      assignedFirstPendingAsCurrent = true;
      uiStatus = "current";
    }

    const completedAtIso =
      item.service.completed_at ||
      item.service.completion_details?.completedAt ||
      item.service.failure_details?.completedAt ||
      null;

    return {
      id: item.id,
      serviceUuid: item.service.id,
      serviceCode: item.service.service_id || "",
      type: item.service.type || "entrega",
      customerName: item.service.customer_name || "Cliente não informado",
      address: item.service.address || "",
      serviceNumber: index + 1,
      positionLabel: item.positionLabel || null,
      rawStatus,
      status: uiStatus,
      estimatedTime: formatShortTime(item.estimatedArrival),
      actualTime: isFinalized ? formatShortTime(completedAtIso) : undefined,
      estimatedArrivalIso: item.estimatedArrival || null,
      completedAtIso,
      timeWindow: item.service.time_window || null,
      completionOrder: isFinalized ? completionCounter : undefined,
      latitude: item.service.latitude ?? null,
      longitude: item.service.longitude ?? null,
    };
  });
}

/**
 * Calcula o índice real de pontualidade comparando `completed_at` com
 * `estimated_arrival_time` (retorna `null` se não houver paradas avaliáveis).
 */
export function calculateRouteOnTimePerformance(
  stops: MonitoredStop[]
): number | null {
  const evaluable = stops.filter(
    (stop) =>
      stop.status === "completed" &&
      Boolean(stop.completedAtIso) &&
      Boolean(stop.estimatedArrivalIso)
  );

  if (evaluable.length === 0) return null;

  let onTimeCount = 0;
  for (const stop of evaluable) {
    try {
      const actual = parseISO(stop.completedAtIso!);
      const estimated = parseISO(stop.estimatedArrivalIso!);
      if (isValid(actual) && isValid(estimated) && actual.getTime() <= estimated.getTime()) {
        onTimeCount++;
      }
    } catch {
      // Ignora datas malformadas
    }
  }

  return Math.round((onTimeCount / evaluable.length) * 100);
}

export function buildMonitoredRoute(
  route: RawMonitoringRoute,
  boundaryServicesMap: Map<string, RawMonitoringService>,
  agentLocation?: MonitoredRoute["currentLocation"]
): MonitoredRoute {
  const stops = buildRouteStops(route, boundaryServicesMap);
  const collections = stops.filter((s) => s.type === "coleta");
  const deliveries = stops.filter((s) => s.type !== "coleta");

  const localProgress = computeLocalRouteProgress({
    id: route.id,
    name: route.name,
    agent_id: route.agent_id || "",
    agent_alias: route.agent_alias,
    start_time: route.start_time,
    total_distance: 0,
    total_duration: 0,
    status: route.status || "assigned",
    start_location_type: route.start_location_type,
    start_location_reference: route.start_location_reference,
    end_location_type: route.end_location_type,
    end_location_reference: route.end_location_reference,
    updated_at: route.updated_at,
    agent: route.agent ? { name: route.agent.name || "" } : null,
    route_stops: stops.map((s) => ({
      service_id: s.serviceUuid,
      service: {
        id: s.serviceUuid,
        status: s.rawStatus,
        completed_at: s.completedAtIso,
        updated_at: route.updated_at,
      },
    })),
  });

  return {
    id: route.id,
    name: route.name,
    status: route.status || "assigned",
    startTime: route.start_time,
    updatedAt: route.updated_at || null,
    agentId: route.agent_id || null,
    agentName: route.agent?.name || null,
    agentAlias: route.agent_alias || null,
    agentDisplay: formatAgentDisplay(route.agent?.name, route.agent_alias),
    stops,
    collectionsTotal: collections.length,
    collectionsDone: collections.filter((s) => s.status === "completed").length,
    deliveriesTotal: deliveries.length,
    deliveriesDone: deliveries.filter((s) => s.status === "completed").length,
    onTimePerformance: calculateRouteOnTimePerformance(stops),
    currentLocation: agentLocation,
    localProgress,
  };
}

export function getEffectiveMonitoringProgress(
  route: MonitoredRoute,
  progressMap?: Record<string, RouteProgressSummary>
): RouteProgressSummary | undefined {
  return selectEffectiveRouteProgress(
    progressMap?.[route.id],
    route.localProgress
  );
}

/**
 * Classifica rotas nas abas operacionais de `/realtime`:
 * - `active`: rotas em andamento ou aguardando saída (`completed` 100% sai da fila ativa).
 * - `issues`: qualquer rota com pelo menos 1 ocorrência (`failed > 0`), mesmo após encerrada.
 * - `completed`: rotas finalizadas sem ocorrências (`failed === 0`).
 * - `all`: todas as rotas não canceladas do período.
 */
export function filterMonitoredRoutes(
  routes: MonitoredRoute[],
  tab: RealtimeRouteTab,
  progressMap?: Record<string, RouteProgressSummary>,
  searchTerm = ""
): MonitoredRoute[] {
  const normalizedSearch = searchTerm.trim().toLowerCase();

  const statusPriority = (status: string) => {
    if (status === "in-progress") return 0;
    if (status === "accepted") return 1;
    if (status === "assigned" || status === "draft") return 2;
    return 3;
  };

  return routes
    .filter((route) => {
      if (normalizedSearch) {
        const matchesRoute =
          route.name.toLowerCase().includes(normalizedSearch) ||
          route.agentDisplay.toLowerCase().includes(normalizedSearch) ||
          route.stops.some(
            (s) =>
              s.customerName.toLowerCase().includes(normalizedSearch) ||
              s.serviceCode.toLowerCase().includes(normalizedSearch)
          );
        if (!matchesRoute) return false;
      }

      const eff = getEffectiveMonitoringProgress(route, progressMap);
      const failedCount = eff?.failed ?? route.stops.filter((s) => s.status === "cancelled").length;
      const isCompletedRoute = route.status === "completed";

      switch (tab) {
        case "active":
          return !isCompletedRoute;
        case "issues":
          return failedCount > 0;
        case "completed":
          return isCompletedRoute && failedCount === 0;
        case "all":
        default:
          return true;
      }
    })
    .sort((a, b) => {
      const diff = statusPriority(a.status) - statusPriority(b.status);
      if (diff !== 0) return diff;
      return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
    });
}
