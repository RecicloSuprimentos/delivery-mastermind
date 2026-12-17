import { useQuery } from "@tanstack/react-query";
import { endOfDay, format, isToday, startOfDay } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { queryKeys } from "@/lib/queryKeys";
import type { SystemSettings } from "@/types/routes";
import type {
  GeoLocation,
  MonitoredRoute,
  OperationalBasePoint,
  UnassignedMapService,
} from "@/types/monitoring";
import {
  buildMonitoredRoute,
  type RawMonitoringRoute,
  type RawMonitoringService,
} from "@/utils/agentDataUtils";

const SERVICE_SELECT =
  "id, service_id, type, customer_name, address, time_window, status, latitude, longitude, completed_at, updated_at, completion_details, failure_details";

/**
 * Carrega as rotas monitoradas do dia em consultas em lote (sem N+1),
 * reaproveitando a configuração da base operacional em cache.
 */
export const useAgentsData = (
  selectedDate: Date,
  options?: { includeUnassignedServices?: boolean }
) => {
  const dateKey = format(selectedDate, "yyyy-MM-dd");
  const viewingToday = isToday(selectedDate);
  const includeUnassigned = Boolean(options?.includeUnassignedServices);

  const routesQuery = useQuery<MonitoredRoute[]>({
    queryKey: queryKeys.agents.data(dateKey),
    queryFn: async () => {
      const startIso = startOfDay(selectedDate).toISOString();
      const endIso = endOfDay(selectedDate).toISOString();

      let routesReq = supabase
        .from("routes")
        .select(
          `
          id,
          name,
          status,
          start_time,
          updated_at,
          agent_id,
          agent_alias,
          start_location_type,
          start_location_reference,
          end_location_type,
          end_location_reference,
          agent:system_users(name),
          route_stops(
            id,
            service_id,
            sequence_number,
            estimated_arrival_time,
            estimated_departure_time,
            service:services(${SERVICE_SELECT})
          )
        `
        )
        .neq("status", "cancelled")
        .order("start_time", { ascending: true });

      if (viewingToday) {
        routesReq = routesReq.or(
          `and(start_time.gte."${startIso}",start_time.lte."${endIso}"),status.eq.in-progress`
        );
      } else {
        routesReq = routesReq
          .gte("start_time", startIso)
          .lte("start_time", endIso);
      }

      const { data: rawRoutes, error: routesError } = await routesReq;
      if (routesError) throw routesError;

      const routesList = (rawRoutes || []) as unknown as RawMonitoringRoute[];
      if (routesList.length === 0) return [];

      // Identifica serviços de início/término que não estejam em route_stops
      const embeddedServiceIds = new Set<string>();
      const missingBoundaryIds = new Set<string>();

      for (const route of routesList) {
        for (const stop of route.route_stops || []) {
          if (stop.service?.id) {
            embeddedServiceIds.add(stop.service.id);
          }
        }
      }

      for (const route of routesList) {
        if (
          route.start_location_type === "service" &&
          route.start_location_reference &&
          !embeddedServiceIds.has(route.start_location_reference)
        ) {
          missingBoundaryIds.add(route.start_location_reference);
        }
        if (
          route.end_location_type === "service" &&
          route.end_location_reference &&
          !embeddedServiceIds.has(route.end_location_reference)
        ) {
          missingBoundaryIds.add(route.end_location_reference);
        }
      }

      const boundaryServicesMap = new Map<string, RawMonitoringService>();
      const agentIds = Array.from(
        new Set(
          routesList
            .map((r) => r.agent_id)
            .filter((id): id is string => Boolean(id))
        )
      );

      const [boundaryResult, locationsResult] = await Promise.all([
        missingBoundaryIds.size > 0
          ? supabase
              .from("services")
              .select(SERVICE_SELECT)
              .in("id", Array.from(missingBoundaryIds))
          : Promise.resolve({ data: [] as RawMonitoringService[], error: null }),
        agentIds.length > 0
          ? supabase
              .from("agent_locations")
              .select("agent_id, latitude, longitude, timestamp")
              .in("agent_id", agentIds)
              .order("timestamp", { ascending: false })
              .limit(Math.max(agentIds.length * 3, 20))
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (!boundaryResult.error && boundaryResult.data) {
        for (const svc of boundaryResult.data as RawMonitoringService[]) {
          boundaryServicesMap.set(svc.id, svc);
        }
      }

      const latestLocationByAgent = new Map<string, GeoLocation>();
      if (!locationsResult.error && locationsResult.data) {
        for (const loc of locationsResult.data) {
          if (
            loc.agent_id &&
            typeof loc.latitude === "number" &&
            typeof loc.longitude === "number" &&
            !latestLocationByAgent.has(loc.agent_id)
          ) {
            latestLocationByAgent.set(loc.agent_id, {
              latitude: loc.latitude,
              longitude: loc.longitude,
              timestamp: loc.timestamp,
            });
          }
        }
      }

      return routesList.map((route) =>
        buildMonitoredRoute(
          route,
          boundaryServicesMap,
          route.agent_id ? latestLocationByAgent.get(route.agent_id) : undefined
        )
      );
    },
    refetchInterval: 30000,
    refetchOnMount: "always",
    staleTime: 0,
  });

  // Lê base operacional direto do cache compartilhado de systemSettings
  const settingsQuery = useQuery<SystemSettings | null>({
    queryKey: queryKeys.settings.system,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("system_settings")
        .select("*")
        .maybeSingle();
      if (error) throw error;
      return data as SystemSettings | null;
    },
    staleTime: 5 * 60_000,
  });

  // Busca serviços sem rota apenas quando a camada correspondente está ativada no mapa
  const unassignedQuery = useQuery<UnassignedMapService[]>({
    queryKey: [...queryKeys.services.all, "realtime-unassigned"] as const,
    enabled: includeUnassigned,
    refetchInterval: 60000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("services")
        .select(
          "id, service_id, type, customer_name, address, time_window, status, latitude, longitude"
        )
        .eq("status", "not-assigned")
        .not("latitude", "is", null)
        .not("longitude", "is", null)
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) throw error;

      return (data || [])
        .filter(
          (s): s is typeof s & { latitude: number; longitude: number } =>
            typeof s.latitude === "number" && typeof s.longitude === "number"
        )
        .map((s) => ({
          id: s.id,
          serviceCode: s.service_id,
          type: s.type,
          customerName: s.customer_name,
          address: s.address,
          timeWindow: s.time_window,
          status: s.status || "not-assigned",
          latitude: s.latitude,
          longitude: s.longitude,
        }));
    },
  });

  const operationalBase: OperationalBasePoint | null =
    settingsQuery.data &&
    typeof settingsQuery.data.operational_base_latitude === "number" &&
    typeof settingsQuery.data.operational_base_longitude === "number"
      ? {
          address: settingsQuery.data.operational_base_address,
          latitude: settingsQuery.data.operational_base_latitude,
          longitude: settingsQuery.data.operational_base_longitude,
        }
      : null;

  return {
    data: routesQuery.data || [],
    isLoading: routesQuery.isLoading,
    isFetching: routesQuery.isFetching,
    error: routesQuery.error,
    refetch: routesQuery.refetch,
    operationalBase,
    unassignedServices: unassignedQuery.data || [],
  };
};
