import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { DriverStop, RouteActivityLog, RouteProgressSummary } from "@/types/driver";
import { queryKeys } from "@/lib/queryKeys";

export const useRoutesProgress = (routeIds: string[]) => {
  const sortedIds = [...routeIds].sort();

  return useQuery<Record<string, RouteProgressSummary>>({
    queryKey: queryKeys.routes.progress(sortedIds.join(",")),
    queryFn: async () => {
      if (sortedIds.length === 0) return {};

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) return {};

      const res = await fetch("/api/driver/admin/routes-progress", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ route_ids: sortedIds }),
      });

      if (!res.ok) return {};
      const json = await res.json();
      return (json.progress || {}) as Record<string, RouteProgressSummary>;
    },
    enabled: sortedIds.length > 0,
    refetchInterval: 15000,
    refetchOnMount: "always",
    staleTime: 0,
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
