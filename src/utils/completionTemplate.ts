import type {
  CompletionTemplate,
  CompletionTemplateAction,
  PaymentMethodOption,
  PrepaidMethodKey,
} from "@/types/driver";

export interface CompletionActionMeta {
  value: CompletionTemplateAction;
  label: string;
  shortLabel: string;
  description: string;
  allowedFor: Array<"coleta" | "entrega">;
  confirmButtonLabel: string;
}

export interface PrepaidMethodOption {
  key: PrepaidMethodKey;
  label: string;
  observationLine: string;
  summaryText: string;
}

export const PREPAID_METHOD_OPTIONS: PrepaidMethodOption[] = [
  {
    key: "pix",
    label: "PIX",
    observationLine: "Somente Entregar - Pago no Pix",
    summaryText: "Pago no Pix",
  },
  {
    key: "link_cartao",
    label: "Link de cartão",
    observationLine: "Somente Entregar - Pago por link",
    summaryText: "Pago por link",
  },
  {
    key: "boleto",
    label: "Boleto",
    observationLine: "Somente Entregar - Pago no boleto",
    summaryText: "Pago no boleto",
  },
  {
    key: "garantia_reparo",
    label: "Garantia / Reparo",
    observationLine: "Somente Entregar - Garantia / Reparo",
    summaryText: "Garantia / Reparo",
  },
  {
    key: "mensalista",
    label: "Mensalista",
    observationLine: "Somente Entregar - Mensalista",
    summaryText: "Mensalista",
  },
  {
    key: "site",
    label: "Site",
    observationLine: "Somente Entregar - Pago pelo site",
    summaryText: "Pago pelo site",
  },
];

export const COLLECTION_ITEM_PRESETS = [
  "01 cartucho",
  "02 cartuchos",
  "01 toner",
  "02 toners",
] as const;

const VALID_PREPAID_KEYS = new Set<string>(
  PREPAID_METHOD_OPTIONS.map((opt) => opt.key)
);

export function getPrepaidMethodMeta(
  key: PrepaidMethodKey | string | null | undefined
): PrepaidMethodOption | null {
  if (!key) return null;
  return PREPAID_METHOD_OPTIONS.find((opt) => opt.key === key) ?? null;
}

export const COMPLETION_ACTIONS: Record<CompletionTemplateAction, CompletionActionMeta> = {
  somente_entregar: {
    value: "somente_entregar",
    label: "Somente Entregar (já pago)",
    shortLabel: "Somente Entregar",
    description: "Pago antecipado. O agente não precisa cobrar pagamento na entrega.",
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

  const prepaidMethod =
    typeof obj.prepaid_method === "string" && VALID_PREPAID_KEYS.has(obj.prepaid_method)
      ? (obj.prepaid_method as PrepaidMethodKey)
      : null;

  return {
    action,
    prepaid_method: prepaidMethod,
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
      return template.prepaid_method
        ? { action: "somente_entregar", prepaid_method: template.prepaid_method }
        : { action: "somente_entregar" };
    }
    case "troca": {
      const result: CompletionTemplate = { action: "troca" };
      const swapNote = trimOrNull(template.swap_note);
      if (swapNote) result.swap_note = swapNote;
      if (template.payment_method_id) result.payment_method_id = template.payment_method_id;
      return result;
    }
    case "entrega_receber": {
      return {
        action: "entrega_receber",
        payment_method_id: template.payment_method_id || null,
      };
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
const RECEIVE_EXCLUDED_METHODS = new Set([
  "pix",
  "boleto",
  "garantia/reparo",
  "mensalista",
  "site",
]);

function normalizePaymentLabel(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function isCardPaymentMethod(name: string | null | undefined): boolean {
  if (!name) return false;
  return normalizePaymentLabel(name).includes("cartao");
}

const STANDARD_ONSITE_METHODS = new Set([
  "dinheiro",
  "cartao credito",
  "cartao debito",
]);

export function isStandardOnsitePayment(name: string | null | undefined): boolean {
  if (!name) return false;
  return STANDARD_ONSITE_METHODS.has(normalizePaymentLabel(name));
}

export interface DriverPaymentBuckets {
  primaryMethods: PaymentMethodOption[];
  exceptionMethods: PaymentMethodOption[];
}

/**
 * Separa formas de pagamento presenciais comuns (Dinheiro, Cartão Crédito/Débito)
 * das formas de exceção (PIX, Boleto, etc.) para o app do entregador.
 */
export function classifyDriverPaymentMethods(
  paymentMethods: PaymentMethodOption[]
): DriverPaymentBuckets {
  const primaryMethods: PaymentMethodOption[] = [];
  const exceptionMethods: PaymentMethodOption[] = [];

  for (const method of paymentMethods) {
    if (isStandardOnsitePayment(method.name)) {
      primaryMethods.push(method);
    } else {
      exceptionMethods.push(method);
    }
  }

  return { primaryMethods, exceptionMethods };
}

export interface DeliveryPaymentEvaluation {
  paymentChanged: boolean;
  isPaymentException: boolean;
  expectedPaymentLabel: string | null;
}

/**
 * Avalia se a forma de pagamento escolhida pelo entregador diverge do planejado
 * pelo admin e se caracteriza exceção que exige justificativa em observações.
 */
export function evaluateDeliveryPaymentState(
  template: CompletionTemplate | null,
  chosenPaymentId: string,
  paymentMethods: PaymentMethodOption[]
): DeliveryPaymentEvaluation {
  if (!template) {
    return {
      paymentChanged: false,
      isPaymentException: false,
      expectedPaymentLabel: null,
    };
  }

  const chosenMethod = paymentMethods.find((m) => m.id === chosenPaymentId) || null;

  if (template.action === "somente_entregar") {
    if (!chosenPaymentId) {
      return {
        paymentChanged: false,
        isPaymentException: false,
        expectedPaymentLabel: null,
      };
    }
    const prepaid = getPrepaidMethodMeta(template.prepaid_method);
    return {
      paymentChanged: true,
      isPaymentException: true,
      expectedPaymentLabel: prepaid ? `Já pago (${prepaid.label})` : "Já pago",
    };
  }

  if (template.action === "entrega_receber" || template.action === "troca") {
    if (!chosenPaymentId) {
      return {
        paymentChanged: false,
        isPaymentException: false,
        expectedPaymentLabel: getPaymentMethodName(
          template.payment_method_id,
          paymentMethods,
          template.action
        ),
      };
    }

    const expectedLabel = getPaymentMethodName(
      template.payment_method_id,
      paymentMethods,
      template.action
    );

    if (!template.payment_method_id) {
      // Em troca sem pagamento previsto, cobrar diferença exige nota se for exceção fora do presencial padrão
      const paymentChanged = template.action === "troca";
      const isException =
        paymentChanged && !!chosenMethod && !isStandardOnsitePayment(chosenMethod.name);
      return {
        paymentChanged,
        isPaymentException: isException,
        expectedPaymentLabel: paymentChanged ? "Sem cobrança" : null,
      };
    }

    const expectedIsCard = expectedLabel === "CARTÃO";
    const matchesExpected = expectedIsCard
      ? isCardPaymentMethod(chosenMethod?.name)
      : chosenPaymentId === template.payment_method_id;

    if (matchesExpected) {
      return {
        paymentChanged: false,
        isPaymentException: false,
        expectedPaymentLabel: expectedLabel,
      };
    }

    // Mudou de forma prevista; se mudou para método não-presencial (ex: PIX), exige justificativa
    const isException = !!chosenMethod && !isStandardOnsitePayment(chosenMethod.name);
    return {
      paymentChanged: true,
      isPaymentException: isException,
      expectedPaymentLabel: expectedLabel,
    };
  }

  return {
    paymentChanged: false,
    isPaymentException: false,
    expectedPaymentLabel: null,
  };
}

/**
 * Remove a linha automática gerada pelo template do início de `observations`
 * para evitar exibição duplicada no card/modal do entregador.
 */
export function stripObservationPrefix(
  observations: string | null | undefined,
  template: CompletionTemplate | null,
  paymentMethods: PaymentMethodOption[]
): string {
  const raw = (observations || "").trim();
  if (!raw || !template) return raw;

  const lines = raw.split(/\r?\n/);
  const firstLine = lines[0]?.trim() || "";
  const expectedPrefix = buildObservationPrefix(template, paymentMethods);

  const actionPrefixes: Record<CompletionTemplateAction, string[]> = {
    somente_entregar: ["Somente Entregar"],
    entrega_receber: ["Entrega e Receber"],
    troca: ["Troca"],
    recolher_itens: ["Recolher "],
  };

  const matchesExact = !!expectedPrefix && firstLine === expectedPrefix;
  const matchesActionLine = (actionPrefixes[template.action] || []).some(
    (prefix) => firstLine === prefix || firstLine.startsWith(`${prefix} - `) || (prefix === "Recolher " && firstLine.startsWith(prefix))
  );

  if (matchesExact || matchesActionLine) {
    return lines.slice(1).join("\n").trim();
  }

  return raw;
}

/**
 * Monta as opções de pagamento para o seletor de acordo com a ação:
 * - "troca": remove mensalista/site/boleto e unifica cartão crédito/débito em "CARTÃO"
 * - "entrega_receber": oculta PIX/boleto/garantia-reparo/mensalista/site e unifica cartão crédito/débito em "CARTÃO"
 */
export function buildPaymentOptionsForAction(
  paymentMethods: PaymentMethodOption[],
  action: CompletionTemplateAction | null | undefined
): SelectablePaymentOption[] {
  if (action !== "troca" && action !== "entrega_receber") {
    return paymentMethods.map((m) => ({
      key: m.id,
      label: m.name,
      primaryId: m.id,
      matchIds: [m.id],
    }));
  }

  const excluded =
    action === "troca" ? SWAP_EXCLUDED_METHODS : RECEIVE_EXCLUDED_METHODS;

  const options: SelectablePaymentOption[] = [];
  const cardMatchIds: string[] = [];
  let cardPrimaryId: string | null = null;

  for (const method of paymentMethods) {
    const normalized = normalizePaymentLabel(method.name);
    if (excluded.has(normalized)) continue;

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

  if (
    (action === "troca" || action === "entrega_receber") &&
    normalizePaymentLabel(found.name).includes("cartao")
  ) {
    return "CARTÃO";
  }
  return found.name;
}

function formatPaymentPhrase(
  action: "entrega_receber" | "troca",
  methodName: string
): string {
  const norm = normalizePaymentLabel(methodName);
  if (action === "entrega_receber") {
    if (norm === "dinheiro") return "Receber em Dinheiro";
    if (norm === "cartao") return "Receber no Cartão";
    if (norm === "garantia/reparo") return "Garantia / Reparo";
    if (norm === "pix") return "Receber no Pix";
    return `Receber via ${methodName}`;
  }

  if (norm === "dinheiro") return "Diferença em Dinheiro";
  if (norm === "cartao") return "Diferença no Cartão";
  if (norm === "pix") return "Diferença no Pix";
  if (norm === "garantia/reparo") return "Garantia / Reparo";
  return `Diferença: ${methodName}`;
}

/**
 * Gera a linha automática para o início do campo Observações com base no template.
 */
export function buildObservationPrefix(
  template: CompletionTemplate | null,
  paymentMethods: PaymentMethodOption[]
): string | null {
  if (!template) return null;

  switch (template.action) {
    case "somente_entregar": {
      const meta = getPrepaidMethodMeta(template.prepaid_method);
      return meta ? meta.observationLine : "Somente Entregar";
    }
    case "entrega_receber": {
      const methodName = getPaymentMethodName(
        template.payment_method_id,
        paymentMethods,
        "entrega_receber"
      );
      if (!methodName) return "Entrega e Receber";
      return `Entrega e Receber - ${formatPaymentPhrase("entrega_receber", methodName)}`;
    }
    case "troca": {
      const swapNote = template.swap_note?.trim();
      const methodName = getPaymentMethodName(
        template.payment_method_id,
        paymentMethods,
        "troca"
      );
      const parts: string[] = [];
      if (swapNote) parts.push(`Retirar: ${swapNote}`);
      if (methodName) parts.push(formatPaymentPhrase("troca", methodName));
      return parts.length > 0 ? `Troca - ${parts.join(" | ")}` : "Troca";
    }
    case "recolher_itens": {
      const items = template.collected_items?.trim();
      return items ? `Recolher ${items}` : "Recolher itens";
    }
    default:
      return null;
  }
}

/**
 * Atualiza a primeira linha automática de Observações preservando texto legado/manual ao final.
 */
export function syncObservationsWithPrefix(
  currentObservations: string,
  prevPrefix: string | null,
  nextPrefix: string | null
): string {
  let body = currentObservations;

  if (prevPrefix) {
    if (body === prevPrefix) {
      body = "";
    } else if (body.startsWith(`${prevPrefix}\n`)) {
      body = body.slice(prevPrefix.length + 1);
    }
  }

  const cleanBody = body.replace(/^\n+/, "");
  if (!nextPrefix) {
    return cleanBody;
  }
  return cleanBody ? `${nextPrefix}\n${cleanBody}` : nextPrefix;
}
