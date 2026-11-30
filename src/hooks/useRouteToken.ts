import { supabase } from "@/integrations/supabase/client";
import type { RouteTokenRecord } from "@/types/driver";

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    throw new Error("Sessão expirada. Faça login novamente.");
  }

  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${session.access_token}`,
  };
}

export function getDriverRouteUrl(token: string): string {
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://roterizador.mgbase.com.br";
  return `${origin}/rota/${token}`;
}

export function getDriverAccessPortalUrl(): string {
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://roterizador.mgbase.com.br";
  return `${origin}/acesso`;
}

/**
 * Garante ou cria um token temporário válido (12h) para uma rota.
 */
export async function ensureRouteToken(
  routeId: string,
  forceNew = false
): Promise<RouteTokenRecord> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch("/api/driver/admin/generate-token", {
    method: "POST",
    headers,
    body: JSON.stringify({ route_id: routeId, force_new: forceNew }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Erro ao gerar link de acesso da rota.");
  }
  return data as RouteTokenRecord;
}

/**
 * Consulta o token ativo (ou último token) de uma rota sem criar um novo.
 */
export async function fetchRouteTokenStatus(routeId: string): Promise<{
  active_token: RouteTokenRecord | null;
  latest_token: RouteTokenRecord | null;
}> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/driver/admin/token-status?route_id=${encodeURIComponent(routeId)}`, {
    method: "GET",
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Erro ao consultar acesso da rota.");
  }
  return data;
}

/**
 * Revoga imediatamente qualquer link/código ativo para a rota.
 */
export async function revokeRouteToken(routeId: string): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch("/api/driver/admin/revoke-token", {
    method: "POST",
    headers,
    body: JSON.stringify({ route_id: routeId }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Erro ao revogar acesso da rota.");
  }
}
