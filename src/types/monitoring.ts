import type { RouteProgressSummary } from "@/types/driver";

export interface GeoLocation {
  latitude: number;
  longitude: number;
  timestamp?: string | null;
}

export type MonitoredStopStatus = "completed" | "cancelled" | "current" | "pending";

export interface MonitoredStop {
  id: string;
  serviceUuid: string;
  serviceCode: string;
  type: "coleta" | "entrega" | string;
  customerName: string;
  address: string;
  serviceNumber: number;
  positionLabel?: string | null;
  rawStatus: string;
  status: MonitoredStopStatus;
  estimatedTime: string;
  actualTime?: string;
  estimatedArrivalIso?: string | null;
  completedAtIso?: string | null;
  timeWindow?: string | null;
  completionOrder?: number;
  latitude?: number | null;
  longitude?: number | null;
}

export interface MonitoredRoute {
  id: string;
  name: string;
  status: string;
  startTime: string;
  updatedAt?: string | null;
  agentId: string | null;
  agentName?: string | null;
  agentAlias?: string | null;
  agentDisplay: string;
  stops: MonitoredStop[];
  collectionsTotal: number;
  collectionsDone: number;
  deliveriesTotal: number;
  deliveriesDone: number;
  onTimePerformance: number | null;
  currentLocation?: GeoLocation;
  localProgress?: RouteProgressSummary;
}

export interface UnassignedMapService {
  id: string;
  serviceCode: string;
  type: "coleta" | "entrega" | string;
  customerName: string;
  address: string;
  timeWindow?: string | null;
  status: string;
  latitude: number;
  longitude: number;
}

export interface OperationalBasePoint {
  address: string | null;
  latitude: number;
  longitude: number;
}

export type RealtimeRouteTab = "active" | "issues" | "completed" | "all";
