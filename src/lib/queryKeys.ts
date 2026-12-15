export const queryKeys = {
  routes: {
    all: ["routes"] as const,
    list: (statusFilter: string) => ["routes", statusFilter] as const,
    detailPrefix: ["route"] as const,
    detail: (routeId?: string | null) => ["route", routeId] as const,
    statsPrefix: ["route-stats"] as const,
    stats: (routeId: string) => ["route-stats", routeId] as const,
    distancesBatchPrefix: ["routes-distances-batch"] as const,
    distancesBatch: (idsKey: string) => ["routes-distances-batch", idsKey] as const,
    progressPrefix: ["routes-progress"] as const,
    progress: (idsKey: string) => ["routes-progress", idsKey] as const,
    adminDetailsPrefix: ["admin-route-details"] as const,
    adminDetails: (routeId: string | null) => ["admin-route-details", routeId] as const,
    availableServicesPrefix: ["available_services"] as const,
    availableServices: (routeId?: string | null) => ["available_services", routeId] as const,
  },
  services: {
    all: ["services"] as const,
    kanban: ["services-kanban"] as const,
    agentsPrefix: ["services-agents"] as const,
    agents: (ids: string[]) => ["services-agents", ids] as const,
    routeAgentPrefix: ["service-route-agent"] as const,
    routeAgent: (serviceId?: string) => ["service-route-agent", serviceId] as const,
    detailPrefix: ["service"] as const,
    detail: (serviceId?: string | null) => ["service", serviceId] as const,
  },
  dashboard: {
    statsPrefix: ["dashboard-stats"] as const,
    stats: (period: string) => ["dashboard-stats", period] as const,
  },
  agents: {
    all: ["agents"] as const,
    dataPrefix: ["agents-data"] as const,
    data: (isoDate: string) => ["agents-data", isoDate] as const,
  },
  settings: {
    system: ["systemSettings"] as const,
  },
  directions: {
    byKey: (key: string) => ["directions", key] as const,
  },
} as const;
