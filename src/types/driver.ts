export type CompletionTemplateAction =
  | "somente_entregar"
  | "troca"
  | "entrega_receber"
  | "recolher_itens";

export type PrepaidMethodKey =
  | "pix"
  | "link_cartao"
  | "boleto"
  | "garantia_reparo"
  | "mensalista"
  | "site";

export interface CompletionTemplate {
  action: CompletionTemplateAction;
  prepaid_method?: PrepaidMethodKey | null;
  swap_note?: string | null;
  payment_method_id?: string | null;
  payment_note?: string | null;
  collected_items?: string | null;
}

export interface RouteTokenRecord {
  id: string;
  route_id: string;
  token: string;
  access_code: string;
  expires_at: string;
  revoked: boolean;
  revoked_at?: string | null;
  last_accessed_at?: string | null;
  created_at: string;
}

export interface DriverService {
  id: string;
  service_id: string;
  type: "coleta" | "entrega";
  customer_name: string;
  phone: string;
  address: string;
  complement?: string | null;
  time_window?: string | null;
  observations?: string | null;
  status: string;
  latitude?: number | null;
  longitude?: number | null;
  completed_at?: string | null;
  updated_at?: string | null;
  completion_template?: CompletionTemplate | null;
  completion_details?: {
    responsibleName?: string;
    paymentMethod?: string;
    collectedItems?: string;
    observations?: string;
    completedAt?: string;
    podPhotoUrl?: string;
    paymentChanged?: boolean;
    expectedPaymentMethod?: string;
    isPaymentException?: boolean;
    swapCompleted?: boolean;
  } | null;
  failure_details?: {
    reason?: string;
    observations?: string;
    completedAt?: string;
    podPhotoUrl?: string;
  } | null;
}

export interface DriverStop {
  id: string;
  route_id: string;
  service_id: string;
  sequence_number: number;
  estimated_arrival_time?: string | null;
  estimated_departure_time?: string | null;
  position_label?: string | null;
  service: DriverService;
}

export interface RouteProgressSummary {
  total: number;
  completed: number;
  failed: number;
  in_transit: number;
  pending: number;
  not_started?: number;
  proofs_count: number;
  last_updated_at?: string | null;
  percent: number;
  failed_percent?: number;
  treated_percent?: number;
  active_token?: {
    access_code: string;
    expires_at: string;
    last_accessed_at?: string | null;
  } | null;
}

export interface PaymentMethodOption {
  id: string;
  name: string;
}

export interface FailureReasonOption {
  id: string;
  reason: string;
  is_other?: boolean | null;
}

export interface DriverRoutePayload {
  token: string;
  access_code: string;
  expires_at: string;
  route: {
    id: string;
    name: string;
    status: string;
    start_time: string;
    total_distance?: number | null;
    total_duration?: number | null;
    agent_name?: string | null;
  };
  stops: DriverStop[];
  progress: RouteProgressSummary;
  payment_methods: PaymentMethodOption[];
  failure_reasons: FailureReasonOption[];
  company: {
    name: string;
    phone?: string | null;
  };
}

export interface RouteActivityLog {
  id: string;
  route_id: string;
  service_id?: string | null;
  action: string;
  details?: Record<string, any> | null;
  ip_address?: string | null;
  created_at: string;
}
