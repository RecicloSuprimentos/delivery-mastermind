import { useEffect, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { debounce } from "lodash-es";

/**
 * Hook centralizado para gerenciar atualizações em tempo real dos serviços e rotas.
 * Unifica invalidações de Kanban, Dashboard e progresso de rotas com debounce.
 */
export const useRealtimeServices = () => {
  const queryClient = useQueryClient();

  const debouncedInvalidateServices = useMemo(
    () =>
      debounce(() => {
        queryClient.invalidateQueries({ queryKey: ["services"] });
        queryClient.invalidateQueries({ queryKey: ["services-kanban"] });
        queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      }, 300),
    [queryClient]
  );

  const debouncedInvalidateRoutes = useMemo(
    () =>
      debounce(() => {
        queryClient.invalidateQueries({ queryKey: ["routes"] });
        queryClient.invalidateQueries({ queryKey: ["routes-progress"] });
        queryClient.invalidateQueries({ queryKey: ["services-agents"] });
      }, 400),
    [queryClient]
  );

  const debouncedInvalidateAgents = useMemo(
    () =>
      debounce(() => {
        queryClient.invalidateQueries({ queryKey: ["agents-data"] });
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
