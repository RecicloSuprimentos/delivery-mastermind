import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { DriverStop, RouteActivityLog, RouteProgressSummary } from "@/types/driver";
import type { Route } from "@/types/routes";
import { queryKeys } from "@/lib/queryKeys";

export const useRoutesProgress = (routeIds: string[]) => {
  const sortedIds = Array.from(new Set(routeIds)).sort();

  return useQuery<Record<string, RouteProgressSummary>>({
    queryKey: queryKeys.routes.progress(sortedIds.join(",")),
    queryFn: async () => {
      if (sortedIds.length === 0) return {};

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error("Sessão ausente para carregar progresso das rotas.");
      }

      const res = await fetch("/api/driver/admin/routes-progress", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ route_ids: sortedIds }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || !json || typeof json.progress !== "object") {
        throw new Error(json?.error || `Falha ao buscar progresso das rotas (${res.status}).`);
      }

      return json.progress as Record<string, RouteProgressSummary>;
    },
    enabled: sortedIds.length > 0,
    placeholderData: keepPreviousData,
    refetchInterval: 60000,
    refetchOnMount: "always",
    staleTime: 0,
  });
};

export interface RouteDistanceStat {
  total_distance: number;
  total_duration: string;
}

export const useRoutesDistanceBatch = (routes: Route[]) => {
  const startedRouteIds = routes
    .filter((r) => r.status === "in-progress" || r.status === "completed")
    .map((r) => r.id)
    .sort();

  return useQuery<Record<string, RouteDistanceStat>>({
    queryKey: queryKeys.routes.distancesBatch(startedRouteIds.join(",")),
    queryFn: async () => {
      if (startedRouteIds.length === 0) return {};

      const { data, error } = await supabase.rpc("calculate_routes_distance_batch", {
        p_route_ids: startedRouteIds,
      });

      if (error) {
        console.warn("[useRoutesDistanceBatch] Fallback para cálculo individual:", error.message);
        return {};
      }

      const map: Record<string, RouteDistanceStat> = {};
      for (const row of data || []) {
        if (!row?.route_id) continue;
        map[row.route_id] = {
          total_distance: Number(row.total_distance || 0),
          total_duration: String(row.total_duration || "00:00:00"),
        };
      }
      return map;
    },
    enabled: startedRouteIds.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 60000,
  });
};

export interface AdminRouteMonitorDetails {
  route: {
    id: string;
    name: string;
    status: string;
    start_time: string;
    total_distance?: number | null;
    total_duration?: number | null;
    agent_alias?: string | null;
    agent?: { name: string } | null;
  };
  stops: DriverStop[];
  progress: RouteProgressSummary;
  active_token: {
    id: string;
    access_code: string;
    expires_at: string;
    last_accessed_at?: string | null;
    created_at: string;
  } | null;
  activity_logs: RouteActivityLog[];
}

export const useAdminRouteDetails = (routeId: string | null, enabled: boolean) => {
  return useQuery<AdminRouteMonitorDetails>({
    queryKey: queryKeys.routes.adminDetails(routeId),
    queryFn: async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error("Sessão expirada.");
      }

      const res = await fetch(
        `/api/driver/admin/route-details?route_id=${encodeURIComponent(routeId!)}`,
        {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        }
      );

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Erro ao carregar acompanhamento da rota.");
      }
      return data as AdminRouteMonitorDetails;
    },
    enabled: !!routeId && enabled,
    refetchInterval: enabled ? 10000 : false,
  });
};
