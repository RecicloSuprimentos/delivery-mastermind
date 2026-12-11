import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Service } from "@/types/routes";
import { queryKeys } from "@/lib/queryKeys";

export const useRouteData = (routeId?: string | null) => {
  const { data: agents } = useQuery({
    queryKey: queryKeys.agents.all,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("system_users")
        .select("*")
        .eq("user_type", "agent");

      if (error) throw error;
      return data;
    },
    staleTime: 60_000,
  });

  const {
    data: services,
    isLoading: isServicesLoading,
    isFetching: isServicesFetching,
    isFetchedAfterMount: isServicesFetchedAfterMount,
    refetch: refetchServices,
  } = useQuery({
    queryKey: queryKeys.routes.availableServices(routeId),
    queryFn: async () => {
      // Busca serviços não-atribuídos
      const { data: notAssigned, error } = await supabase
        .from("services")
        .select("*")
        .eq("status", "not-assigned");

      if (error) throw error;

      let extraServices: Service[] = [];

      // Se estiver editando uma rota existente, busca também os serviços ativos vinculados a ela
      if (routeId) {
        const { data: routeData } = await supabase
          .from("routes")
          .select(`
            start_location_type,
            start_location_reference,
            end_location_type,
            end_location_reference,
            route_stops(service_id)
          `)
          .eq("id", routeId)
          .single();

        if (routeData) {
          const idsToFetch: string[] = [];

          routeData.route_stops?.forEach((s: { service_id?: string | null }) => {
            if (s.service_id) idsToFetch.push(s.service_id);
          });

          if (routeData.start_location_type === "service" && routeData.start_location_reference) {
            idsToFetch.push(routeData.start_location_reference);
          }

          if (routeData.end_location_type === "service" && routeData.end_location_reference) {
            idsToFetch.push(routeData.end_location_reference);
          }

          if (idsToFetch.length > 0) {
            const { data: assigned } = await supabase
              .from("services")
              .select("*")
              .in("id", idsToFetch)
              .neq("status", "cancelled");

            if (assigned) extraServices = assigned as Service[];
          }
        }
      }

      // Mesclar evitando duplicatas
      const all = [...((notAssigned as Service[]) || [])];
      extraServices.forEach((svc) => {
        if (!all.find((s) => s.id === svc.id)) {
          all.push(svc);
        }
      });

      return all;
    },
    staleTime: 0,
    refetchOnMount: "always",
  });

  const { data: settings } = useQuery({
    queryKey: queryKeys.settings.system,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("system_settings")
        .select("*")
        .maybeSingle();

      if (error) throw error;
      return data;
    },
  });

  return {
    agents,
    services,
    settings,
    isServicesLoading,
    isServicesFetching,
    isServicesFetchedAfterMount,
    refetchServices,
  };
};
