import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { ensureRouteToken } from "@/hooks/useRouteToken";
import { invalidateRouteAndServiceQueries } from "@/utils/routeQueryInvalidation";

type RouteInsert = Database["public"]["Tables"]["routes"]["Insert"];

export interface SaveRouteVariables {
  routeData: RouteInsert;
  stops: { service_id: string }[];
  expectedUpdatedAt?: string | null;
}

export const useRouteMutations = (routeId?: string) => {
  const queryClient = useQueryClient();

  const saveRoute = useMutation({
    mutationFn: async ({ routeData, stops, expectedUpdatedAt }: SaveRouteVariables) => {
      const cleanAlias =
        typeof routeData.agent_alias === "string"
          ? routeData.agent_alias.trim() || null
          : null;

      const { data, error } = await supabase.rpc("save_route_atomic", {
        p_route_id: routeId ?? null,
        p_expected_updated_at: routeId ? (expectedUpdatedAt ?? null) : null,
        p_name: routeData.name,
        p_agent_id: routeData.agent_id ?? null,
        p_agent_alias: cleanAlias,
        p_start_time: routeData.start_time,
        p_start_location_type: routeData.start_location_type,
        p_start_location_reference: routeData.start_location_reference,
        p_end_location_type: routeData.end_location_type,
        p_end_location_reference: routeData.end_location_reference,
        p_total_distance: routeData.total_distance ?? null,
        p_total_duration: routeData.total_duration ?? null,
        p_stop_service_ids: stops.map((s) => s.service_id),
      });

      if (error) throw error;

      // Na criação, garante o token QR antes da invalidação e redirecionamento para /routes
      if (!routeId && data?.id) {
        await ensureRouteToken(data.id).catch((err) => {
          console.warn("[DEBUG] Aviso ao gerar token automático da rota:", err?.message || err);
        });
      }

      return data;
    },
    onSuccess: async (savedRoute) => {
      await invalidateRouteAndServiceQueries(queryClient, {
        routeId: savedRoute?.id || routeId,
        includeAgentsData: true,
      });
    },
  });

  const updateRouteStatus = useMutation({
    mutationFn: async ({ routeId: targetRouteId, status }: { routeId: string; status: string }) => {
      const { data: route, error } = await supabase
        .from("routes")
        .update({ status, updated_at: new Date().toISOString() })
        .eq("id", targetRouteId)
        .select()
        .single();

      if (error) throw error;
      return route;
    },
    onSuccess: async (updatedRoute) => {
      await invalidateRouteAndServiceQueries(queryClient, {
        routeId: updatedRoute?.id,
        includeAgentsData: true,
      });
    },
  });

  return {
    saveRoute,
    updateRouteStatus,
  };
};
