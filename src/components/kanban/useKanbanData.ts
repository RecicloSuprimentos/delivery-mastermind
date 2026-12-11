import { useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useOptimizedServices } from "@/hooks/useOptimizedServices";
import { invalidateRouteAndServiceQueries } from "@/utils/routeQueryInvalidation";

/**
 * Hook otimizado para o KanbanBoard.
 */
export const useKanbanData = (searchTerm: string) => {
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const queryClient = useQueryClient();

  const { services, servicesByStatus, isLoading } = useOptimizedServices(searchTerm);

  const handleServiceSelect = useCallback((serviceId: string) => {
    setSelectedServices((prev) => {
      if (prev.includes(serviceId)) {
        return prev.filter((id) => id !== serviceId);
      }
      return [...prev, serviceId];
    });
  }, []);

  const fetchServices = useCallback(() => {
    void invalidateRouteAndServiceQueries(queryClient);
  }, [queryClient]);

  return {
    services,
    servicesByStatus,
    selectedServices,
    handleServiceSelect,
    fetchServices,
    isLoading,
  };
};
