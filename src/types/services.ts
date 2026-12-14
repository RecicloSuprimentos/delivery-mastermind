
import type { CompletionTemplate } from "./driver";

export type ValidStatus = "not-assigned" | "assigned" | "accepted" | "in-transit" | "arrived" | "completed" | "cancelled";

export interface Service {
  id: string;
  type: "coleta" | "entrega";
  service_id: string;
  customer_name: string;
  address: string;
  phone: string;
  email?: string;
  complement?: string;
  time_window?: string;
  observations?: string;
  status: ValidStatus;
  latitude?: number;
  longitude?: number;
  created_at?: string;
  updated_at?: string;
  completed_at?: string;
  assigned_to?: {
    id: string;
    name: string;
  };
  completion_template?: CompletionTemplate | null;
  completion_details?: {
    responsibleName?: string;
    collectedItems?: string;
    observations?: string;
    completedAt?: string;
    paymentMethod?: string;
    podPhotoUrl?: string;
    paymentChanged?: boolean;
    expectedPaymentMethod?: string;
    isPaymentException?: boolean;
    swapCompleted?: boolean;
  };
  failure_details?: {
    reason?: string;
    observations?: string;
    completedAt?: string;
    podPhotoUrl?: string;
  };
}
