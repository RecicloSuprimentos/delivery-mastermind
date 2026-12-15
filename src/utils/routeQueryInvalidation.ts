import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "../lib/queryKeys.ts";

interface InvalidateOptions {
  routeId?: string | null;
  includeAgentsData?: boolean;
}

/**
 * Invalida de forma centralizada e assíncrona todas as queries relacionadas a
 * rotas, paradas, serviços disponíveis, Kanban, métricas e monitoramento.
 * Preserva intacto o cache de direções do Google Maps (queryKeys.directions).
 */
export const invalidateRouteAndServiceQueries = async (
  queryClient: QueryClient,
  options: InvalidateOptions = {}
): Promise<void> => {
  const tasks: Promise<void>[] = [
    queryClient.invalidateQueries({ queryKey: queryKeys.routes.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.routes.detailPrefix }),
    queryClient.invalidateQueries({ queryKey: queryKeys.routes.availableServicesPrefix }),
    queryClient.invalidateQueries({ queryKey: queryKeys.routes.statsPrefix }),
    queryClient.invalidateQueries({ queryKey: queryKeys.routes.distancesBatchPrefix }),
    queryClient.invalidateQueries({ queryKey: queryKeys.routes.progressPrefix }),
    queryClient.invalidateQueries({ queryKey: queryKeys.routes.adminDetailsPrefix }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services.all }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services.kanban }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services.agentsPrefix }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services.routeAgentPrefix }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services.detailPrefix }),
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.statsPrefix }),
  ];

  if (options.routeId) {
    tasks.push(
      queryClient.invalidateQueries({ queryKey: queryKeys.routes.detail(options.routeId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.routes.availableServices(options.routeId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.routes.stats(options.routeId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.routes.adminDetails(options.routeId) })
    );
  }

  if (options.includeAgentsData) {
    tasks.push(queryClient.invalidateQueries({ queryKey: queryKeys.agents.dataPrefix }));
  }

  await Promise.all(tasks);
};
