export interface Location {
  lat: number;
  lng: number;
}

export interface Service {
  id: string;
  type: "coleta" | "entrega";
  service_id: string;
  customer_name: string;
  address: string;
  latitude: number;
  longitude: number;
  time_window?: string;
  status?: string;
}

export interface SystemSettings {
  id: string;
  google_maps_key: string | null;
  operational_base_address: string | null;
  operational_base_latitude: number;
  operational_base_longitude: number;
  service_default_duration: number;
  created_at?: string;
  updated_at?: string;
}

export interface RouteStats {
  distance: number;
  duration: number;
  estimatedTimes: Date[];
}

export interface Route {
  id: string;
  name: string;
  agent_id: string;
  agent_alias?: string | null;
  start_time: string;
  total_distance: number;
  total_duration: number;
  status: string;
  start_location_type?: "operational_base" | "service" | string | null;
  start_location_reference?: string | null;
  end_location_type?: "operational_base" | "service" | string | null;
  end_location_reference?: string | null;
  updated_at?: string | null;
  agent: {
    name: string;
  } | null;
  route_stops: {
    service_id: string;
    service?: {
      id?: string;
      status?: string | null;
      completed_at?: string | null;
      updated_at?: string | null;
    } | null;
  }[];
}

export interface ServiceFailureReason {
  id: string;
  reason: string;
  is_other: boolean;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}
