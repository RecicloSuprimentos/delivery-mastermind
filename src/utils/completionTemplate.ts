import type {
  CompletionTemplate,
  CompletionTemplateAction,
  PaymentMethodOption,
} from "@/types/driver";

export interface CompletionActionMeta {
  value: CompletionTemplateAction;
  label: string;
  shortLabel: string;
  description: string;
  allowedFor: Array<"coleta" | "entrega">;
  confirmButtonLabel: string;
}

export const COMPLETION_ACTIONS: Record<CompletionTemplateAction, CompletionActionMeta> = {
  somente_entregar: {
    value: "somente_entregar",
    label: "Somente Entregar (já pago)",
    shortLabel: "Somente Entregar",
    description: "Pago antecipado (PIX, boleto, link). O agente não precisa cobrar na entrega.",
    allowedFor: ["entrega"],
    confirmButtonLabel: "Confirmar entrega",
  },
  troca: {
    value: "troca",
    label: "Troca (entregar e retirar)",
    shortLabel: "Troca",
    description: "Entregador deixa um item e retira outro, podendo cobrar diferença se aplicável.",
    allowedFor: ["entrega"],
    confirmButtonLabel: "Confirmar troca",
  },
  entrega_receber: {
    value: "entrega_receber",
    label: "Entrega e Receber (cobrar na entrega)",
    shortLabel: "Entrega e Receber",
    description: "Cobrar na entrega. A forma configurada será sugerida, mas o agente pode alterá-la.",
    allowedFor: ["entrega"],
    confirmButtonLabel: "Confirmar e registrar pagamento",
  },
  recolher_itens: {
    value: "recolher_itens",
    label: "Recolher Itens (exclusivo para coleta)",
    shortLabel: "Recolher Itens",
    description: "Pré-define os itens que o agente deverá recolher no local.",
    allowedFor: ["coleta"],
    confirmButtonLabel: "Confirmar coleta",
  },
};

export const COMPLETION_ACTION_LIST: CompletionActionMeta[] = [
  COMPLETION_ACTIONS.somente_entregar,
  COMPLETION_ACTIONS.troca,
  COMPLETION_ACTIONS.entrega_receber,
  COMPLETION_ACTIONS.recolher_itens,
];

/**
 * Verifica se uma ação de conclusão é compatível com o tipo do serviço.
 */
export function isTemplateActionCompatible(
  action: CompletionTemplateAction | undefined | null,
  serviceType: "coleta" | "entrega" | null
): boolean {
  if (!action || !serviceType) return false;
  return COMPLETION_ACTIONS[action]?.allowedFor.includes(serviceType) ?? false;
}

/**
 * Normaliza e sanitiza o JSON vindo do banco ou do formulário.
 */
export function parseCompletionTemplate(raw: unknown): CompletionTemplate | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const action = obj.action;
  if (
    action !== "somente_entregar" &&
    action !== "troca" &&
    action !== "entrega_receber" &&
    action !== "recolher_itens"
  ) {
    return null;
  }

  return {
    action,
    swap_note: typeof obj.swap_note === "string" ? obj.swap_note : null,
    payment_method_id: typeof obj.payment_method_id === "string" ? obj.payment_method_id : null,
    payment_note: typeof obj.payment_note === "string" ? obj.payment_note : null,
    collected_items: typeof obj.collected_items === "string" ? obj.collected_items : null,
  };
}

/**
 * Prepara o payload limpo do template para persistência em JSONB.
 */
export function sanitizeCompletionTemplate(
  template: CompletionTemplate | null,
  serviceType: "coleta" | "entrega" | null
): CompletionTemplate | null {
  if (!template || !isTemplateActionCompatible(template.action, serviceType)) {
    return null;
  }

  const trimOrNull = (v?: string | null) => {
    const t = v?.trim();
    return t ? t : null;
  };

  switch (template.action) {
    case "somente_entregar": {
      const paymentNote = trimOrNull(template.payment_note);
      return paymentNote
        ? { action: "somente_entregar", payment_note: paymentNote }
        : { action: "somente_entregar" };
    }
    case "troca": {
      const result: CompletionTemplate = { action: "troca" };
      const swapNote = trimOrNull(template.swap_note);
      const paymentNote = trimOrNull(template.payment_note);
      if (swapNote) result.swap_note = swapNote;
      if (template.payment_method_id) result.payment_method_id = template.payment_method_id;
      if (paymentNote) result.payment_note = paymentNote;
      return result;
    }
    case "entrega_receber": {
      const result: CompletionTemplate = {
        action: "entrega_receber",
        payment_method_id: template.payment_method_id || null,
      };
      const paymentNote = trimOrNull(template.payment_note);
      if (paymentNote) result.payment_note = paymentNote;
      return result;
    }
    case "recolher_itens": {
      return {
        action: "recolher_itens",
        collected_items: trimOrNull(template.collected_items),
      };
    }
  }
}

export interface SelectablePaymentOption {
  key: string;
  label: string;
  primaryId: string;
  matchIds: string[];
}

const SWAP_EXCLUDED_METHODS = new Set(["mensalista", "site", "boleto"]);

function normalizePaymentLabel(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

/**
 * Monta as opções de pagamento para o seletor de acordo com a ação.
 * Na ação "troca", remove mensalista/site/boleto e unifica crédito/débito em "CARTÃO".
 */
export function buildPaymentOptionsForAction(
  paymentMethods: PaymentMethodOption[],
  action: CompletionTemplateAction | null | undefined
): SelectablePaymentOption[] {
  if (action !== "troca") {
    return paymentMethods.map((m) => ({
      key: m.id,
      label: m.name,
      primaryId: m.id,
      matchIds: [m.id],
    }));
  }

  const options: SelectablePaymentOption[] = [];
  const cardMatchIds: string[] = [];
  let cardPrimaryId: string | null = null;

  for (const method of paymentMethods) {
    const normalized = normalizePaymentLabel(method.name);
    if (SWAP_EXCLUDED_METHODS.has(normalized)) continue;

    if (normalized.includes("cartao")) {
      cardMatchIds.push(method.id);
      if (!cardPrimaryId || normalized.includes("credito")) {
        cardPrimaryId = method.id;
      }
      continue;
    }

    options.push({
      key: method.id,
      label: method.name,
      primaryId: method.id,
      matchIds: [method.id],
    });
  }

  if (cardPrimaryId) {
    options.push({
      key: "cartao_unificado",
      label: "CARTÃO",
      primaryId: cardPrimaryId,
      matchIds: cardMatchIds,
    });
  }

  return options.sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
}

/**
 * Resolve o nome de exibição do método de pagamento sugerido no template.
 */
export function getPaymentMethodName(
  paymentMethodId: string | null | undefined,
  paymentMethods: PaymentMethodOption[],
  action?: CompletionTemplateAction | null
): string | null {
  if (!paymentMethodId) return null;
  const found = paymentMethods.find((m) => m.id === paymentMethodId);
  if (!found) return null;

  if (action === "troca" && normalizePaymentLabel(found.name).includes("cartao")) {
    return "CARTÃO";
  }
  return found.name;
}
