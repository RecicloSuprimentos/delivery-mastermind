import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Service, ValidStatus } from "@/types/services";
import type { CompletionTemplate } from "@/types/driver";

interface ServiceAgentRelation {
  id: string;
  name: string;
}

/**
 * Hook otimizado para buscar dados dos serviços para o Kanban.
 * Prioriza `services.agent_id` direto e só consulta `route_stops` para registros legados sem `agent_id`.
 */
export const useOptimizedServices = (searchTerm: string = "") => {
  const { data: rawServices, isLoading } = useQuery({
    queryKey: ["services-kanban"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("services")
        .select(`
          id,
          type,
          service_id,
          customer_name,
          address,
          phone,
          email,
          complement,
          time_window,
          observations,
          status,
          agent_id,
          agent:system_users(id, name),
          latitude,
          longitude,
          created_at,
          updated_at,
          completed_at,
          completion_template,
          completion_details,
          failure_details
        `)
        .or("status.neq.cancelled,failure_details.not.is.null")
        .order("created_at", { ascending: false });

      if (error) {
        console.error("❌ Erro ao buscar serviços:", error);
        throw error;
      }

      return data || [];
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  // Fallback apenas para serviços legados já atribuídos/finalizados cujo services.agent_id ainda esteja NULL
  const legacyServiceIds = useMemo(() => {
    if (!rawServices) return [];
    return rawServices
      .filter((s) => s.status !== "not-assigned" && !s.agent_id)
      .map((s) => s.id);
  }, [rawServices]);

  const { data: legacyAgentsMap } = useQuery({
    queryKey: ["services-agents", legacyServiceIds],
    enabled: legacyServiceIds.length > 0,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("route_stops")
        .select(`
          service_id,
          routes!inner(
            agent_id,
            agent:system_users!inner(id, name)
          )
        `)
        .in("service_id", legacyServiceIds);

      if (error) throw error;

      const agentMap = new Map<string, ServiceAgentRelation>();
      data?.forEach((stop) => {
        const route = stop.routes as unknown as { agent?: ServiceAgentRelation } | null;
        if (route?.agent) {
          agentMap.set(stop.service_id, {
            id: route.agent.id,
            name: route.agent.name,
          });
        }
      });

      return agentMap;
    },
  });

  const services = useMemo(() => {
    if (!rawServices) return [];

    return rawServices.map((service): Service => {
      const directAgent = service.agent as unknown as ServiceAgentRelation | null;
      const assignedAgent = directAgent?.id
        ? { id: directAgent.id, name: directAgent.name }
        : legacyAgentsMap?.get(service.id);

      return {
        id: service.id,
        type: service.type,
        service_id: service.service_id,
        customer_name: service.customer_name,
        address: service.address,
        phone: service.phone,
        email: service.email || undefined,
        complement: service.complement || undefined,
        time_window: service.time_window || undefined,
        observations: service.observations || undefined,
        status: (service.status || "not-assigned") as ValidStatus,
        latitude: service.latitude || undefined,
        longitude: service.longitude || undefined,
        created_at: service.created_at || undefined,
        updated_at: service.updated_at || undefined,
        completed_at: service.completed_at || undefined,
        completion_template: service.completion_template
          ? (service.completion_template as unknown as CompletionTemplate)
          : undefined,
        completion_details: service.completion_details
          ? (service.completion_details as Service["completion_details"])
          : undefined,
        failure_details: service.failure_details
          ? (service.failure_details as Service["failure_details"])
          : undefined,
        assigned_to: assignedAgent,
      };
    });
  }, [rawServices, legacyAgentsMap]);

  const filteredServices = useMemo(() => {
    if (!searchTerm.trim()) return services;

    const term = searchTerm.toLowerCase().trim();
    return services.filter((service) => {
      return (
        (service.service_id?.toLowerCase() || "").includes(term) ||
        (service.customer_name?.toLowerCase() || "").includes(term) ||
        (service.address?.toLowerCase() || "").includes(term) ||
        (service.phone?.toLowerCase() || "").includes(term) ||
        (service.email?.toLowerCase() || "").includes(term) ||
        (service.observations?.toLowerCase() || "").includes(term)
      );
    });
  }, [services, searchTerm]);

  const servicesByStatus = useMemo(() => {
    const groups: Record<string, Service[]> = {
      "not-assigned": [],
      assigned: [],
      accepted: [],
      "in-transit": [],
      completed: [],
      cancelled: [],
    };

    filteredServices.forEach((service) => {
      if (groups[service.status]) {
        groups[service.status].push(service);
      }
    });

    return groups;
  }, [filteredServices]);

  return {
    services: filteredServices,
    servicesByStatus,
    isLoading,
  };
};
