import type { Service } from "../types/services.ts";

export const isDeliveryFailureService = (
  service?: Pick<Service, "status" | "failure_details"> | null
): boolean => {
  return service?.status === "cancelled" && Boolean(service.failure_details);
};

export const getServiceFinalizationTimestamp = (service: Service): number => {
  const rawDate =
    service.failure_details?.completedAt ??
    service.completed_at ??
    service.updated_at ??
    service.created_at;

  if (!rawDate) return 0;
  const ms = Date.parse(rawDate);
  return Number.isFinite(ms) ? ms : 0;
};

/**
 * Unifica serviços concluídos e não realizados dentro da coluna Finalizado,
 * ordenando do registro mais recente para o mais antigo.
 */
export const mergeFinalizedServices = (
  completedServices: Service[],
  failedServices: Service[]
): Service[] => {
  if (failedServices.length === 0) {
    return [...completedServices].sort(
      (a, b) => getServiceFinalizationTimestamp(b) - getServiceFinalizationTimestamp(a)
    );
  }

  const seen = new Set<string>();
  const combined: Service[] = [];

  for (const svc of [...completedServices, ...failedServices]) {
    if (!svc?.id || seen.has(svc.id)) continue;
    seen.add(svc.id);
    combined.push(svc);
  }

  return combined.sort(
    (a, b) => getServiceFinalizationTimestamp(b) - getServiceFinalizationTimestamp(a)
  );
};
