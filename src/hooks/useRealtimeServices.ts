import { useEffect, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { debounce } from "lodash-es";
import { queryKeys } from "@/lib/queryKeys";

/**
 * Hook centralizado para gerenciar atualizações em tempo real dos serviços e rotas.
 * Unifica invalidações de Kanban, Dashboard, formulários e progresso de rotas com debounce.
 */
export const useRealtimeServices = () => {
  const queryClient = useQueryClient();

  const debouncedInvalidateServices = useMemo(
    () =>
      debounce(() => {
        queryClient.invalidateQueries({ queryKey: queryKeys.services.all });
        queryClient.invalidateQueries({ queryKey: queryKeys.services.kanban });
        queryClient.invalidateQueries({ queryKey: queryKeys.routes.availableServicesPrefix });
        queryClient.invalidateQueries({ queryKey: queryKeys.services.routeAgentPrefix });
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.statsPrefix });
      }, 300),
    [queryClient]
  );

  const debouncedInvalidateRoutes = useMemo(
    () =>
      debounce(() => {
        queryClient.invalidateQueries({ queryKey: queryKeys.routes.all });
        queryClient.invalidateQueries({ queryKey: queryKeys.routes.detailPrefix });
        queryClient.invalidateQueries({ queryKey: queryKeys.routes.availableServicesPrefix });
        queryClient.invalidateQueries({ queryKey: queryKeys.routes.statsPrefix });
        queryClient.invalidateQueries({ queryKey: queryKeys.routes.progressPrefix });
        queryClient.invalidateQueries({ queryKey: queryKeys.routes.adminDetailsPrefix });
        queryClient.invalidateQueries({ queryKey: queryKeys.services.agentsPrefix });
      }, 400),
    [queryClient]
  );

  const debouncedInvalidateAgents = useMemo(
    () =>
      debounce(() => {
        queryClient.invalidateQueries({ queryKey: queryKeys.agents.dataPrefix });
      }, 500),
    [queryClient]
  );

  useEffect(() => {
    let fallbackInterval: ReturnType<typeof setInterval> | undefined;

    const channel = supabase
      .channel("central-realtime")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "services",
        },
        () => {
          debouncedInvalidateServices();
          debouncedInvalidateRoutes();
          debouncedInvalidateAgents();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "routes",
        },
        () => {
          debouncedInvalidateRoutes();
          debouncedInvalidateServices();
          debouncedInvalidateAgents();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "agent_locations",
        },
        () => {
          debouncedInvalidateAgents();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "route_stops",
        },
        () => {
          debouncedInvalidateAgents();
          debouncedInvalidateServices();
          debouncedInvalidateRoutes();
        }
      )
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          if (fallbackInterval) clearInterval(fallbackInterval);
          fallbackInterval = setInterval(() => {
            debouncedInvalidateServices();
            debouncedInvalidateRoutes();
            debouncedInvalidateAgents();
          }, 10000);
        } else if (status === "SUBSCRIBED" && fallbackInterval) {
          clearInterval(fallbackInterval);
          fallbackInterval = undefined;
        }
      });

    return () => {
      supabase.removeChannel(channel);
      if (fallbackInterval) clearInterval(fallbackInterval);
      debouncedInvalidateServices.cancel();
      debouncedInvalidateRoutes.cancel();
      debouncedInvalidateAgents.cancel();
    };
  }, [debouncedInvalidateServices, debouncedInvalidateRoutes, debouncedInvalidateAgents]);

  return {};
};
