import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { queryKeys } from "@/lib/queryKeys";
import { filterAndSortRouteStops } from "@/utils/routeFormSync";

export const useRouteQuery = (routeId?: string | null) => {
  const {
    data: route,
    isLoading,
    isFetching,
    isFetchedAfterMount,
    dataUpdatedAt,
    refetch,
  } = useQuery({
    queryKey: queryKeys.routes.detail(routeId),
    queryFn: async () => {
      if (!routeId) return null;

      // Buscar rota com paradas intermediárias ordenadas por sequence_number
      const { data, error } = await supabase
        .from("routes")
        .select(`
          *,
          route_stops (
            *,
            service:services(*)
          )
        `)
        .eq("id", routeId)
        .order("sequence_number", { referencedTable: "route_stops", ascending: true })
        .single();

      if (error) throw error;
      if (!data) return null;

      // Buscar separadamente os serviços de Início e Fim (quando for do tipo "service")
      let startService = null;
      let endService = null;

      if (data.start_location_type === "service" && data.start_location_reference) {
        const { data: svc } = await supabase
          .from("services")
          .select("*")
          .eq("id", data.start_location_reference)
          .neq("status", "cancelled")
          .maybeSingle();
        startService = svc;
      }

      if (data.end_location_type === "service" && data.end_location_reference) {
        const { data: svc } = await supabase
          .from("services")
          .select("*")
          .eq("id", data.end_location_reference)
          .neq("status", "cancelled")
          .maybeSingle();
        endService = svc;
      }

      const validStopServices = filterAndSortRouteStops(data.route_stops);
      const validStopIds = new Set(validStopServices.map((s) => s.id));
      const cleanRouteStops = (data.route_stops || []).filter(
        (stop) => Boolean(stop?.service && validStopIds.has(stop.service.id))
      );

      return {
        ...data,
        route_stops: cleanRouteStops,
        start_service: startService,
        end_service: endService,
      };
    },
    enabled: !!routeId,
    staleTime: 0,
    refetchOnMount: "always",
  });

  return {
    route,
    isLoading,
    isFetching,
    isFetchedAfterMount,
    dataUpdatedAt,
    refetch,
  };
};
