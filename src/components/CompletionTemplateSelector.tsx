import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  CompletionTemplate,
  CompletionTemplateAction,
  PaymentMethodOption,
  PrepaidMethodKey,
} from "@/types/driver";
import {
  COLLECTION_ITEM_PRESETS,
  COMPLETION_ACTIONS,
  COMPLETION_ACTION_LIST,
  PREPAID_METHOD_OPTIONS,
  buildPaymentOptionsForAction,
  isTemplateActionCompatible,
} from "@/utils/completionTemplate";

interface CompletionTemplateSelectorProps {
  serviceType: "coleta" | "entrega" | null;
  value: CompletionTemplate | null;
  onChange: (value: CompletionTemplate | null) => void;
  paymentMethods?: PaymentMethodOption[];
}

const STATUS_TILE_STYLE: Record<
  CompletionTemplateAction,
  { accentBar: string; activeBg: string; hint: string }
> = {
  somente_entregar: {
    accentBar: "border-l-[#00C875]",
    activeBg: "bg-[#00C875] border-[#00C875] text-white",
    hint: "Já pago",
  },
  troca: {
    accentBar: "border-l-[#A25DDC]",
    activeBg: "bg-[#A25DDC] border-[#A25DDC] text-white",
    hint: "Deixar e retirar",
  },
  entrega_receber: {
    accentBar: "border-l-[#FDAB3D]",
    activeBg: "bg-[#FDAB3D] border-[#FDAB3D] text-white",
    hint: "Cobrar na entrega",
  },
  recolher_itens: {
    accentBar: "border-l-[#579BFC]",
    activeBg: "bg-[#579BFC] border-[#579BFC] text-white",
    hint: "Descrever itens",
  },
};

const INPUT_CLASS =
  "h-9 rounded-[4px] border-[#C3C6D4] bg-white text-[#323338] placeholder:text-[#676879]/70 focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:border-[#0073EA]";

/**
 * Seletor de ação de conclusão no estilo Status Labels do Vibe (monday.com).
 */
export const CompletionTemplateSelector = ({
  serviceType,
  value,
  onChange,
  paymentMethods: externalPaymentMethods,
}: CompletionTemplateSelectorProps) => {
  const { data: queriedPaymentMethods = [] } = useQuery({
    queryKey: ["activePaymentMethods"],
    enabled: !externalPaymentMethods,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payment_methods")
        .select("id, name")
        .eq("is_active", true)
        .order("name");

      if (error) {
        console.error("Erro ao carregar formas de pagamento:", error);
        return [] as PaymentMethodOption[];
      }
      return (data || []) as PaymentMethodOption[];
    },
  });

  const paymentMethods = externalPaymentMethods ?? queriedPaymentMethods;

  const availableActions = COMPLETION_ACTION_LIST.filter((meta) =>
    isTemplateActionCompatible(meta.value, serviceType)
  );

  const paymentOptions = buildPaymentOptionsForAction(
    paymentMethods,
    value?.action
  );

  const handleToggleAction = (action: CompletionTemplateAction) => {
    if (value?.action === action) {
      onChange(null);
      return;
    }

    const nextActionOptions = buildPaymentOptionsForAction(paymentMethods, action);
    const preservedPaymentId =
      (action === "troca" || action === "entrega_receber") &&
      value?.payment_method_id &&
      nextActionOptions.some((o) => o.matchIds.includes(value.payment_method_id!))
        ? value.payment_method_id
        : null;

    onChange({
      action,
      prepaid_method: action === "somente_entregar" ? value?.prepaid_method || null : null,
      swap_note: action === "troca" ? value?.swap_note || "" : null,
      payment_method_id: preservedPaymentId,
      collected_items: action === "recolher_itens" ? value?.collected_items || "" : null,
    });
  };

  const updateField = (patch: Partial<CompletionTemplate>) => {
    if (!value) return;
    onChange({ ...value, ...patch });
  };

  const handlePrepaidToggle = (key: PrepaidMethodKey) => {
    updateField({
      prepaid_method: value?.prepaid_method === key ? null : key,
    });
  };

  const renderPaymentSelector = (required: boolean) => {
    if (paymentOptions.length === 0) {
      return (
        <p className="text-xs text-[#B86D00]">
          Nenhuma forma de pagamento disponível em Configurações.
        </p>
      );
    }

    if (paymentOptions.length <= 8) {
      return (
        <div className="flex flex-wrap gap-1.5">
          {!required && (
            <button
              type="button"
              onClick={() => updateField({ payment_method_id: null })}
              className={`h-8 px-3 rounded-[4px] text-xs font-medium border transition-colors ${
                !value?.payment_method_id
                  ? "bg-[#323338] border-[#323338] text-white"
                  : "bg-white border-[#C3C6D4] text-[#323338] hover:bg-[#E6E9EF]"
              }`}
            >
              Sem cobrança
            </button>
          )}

          {paymentOptions.map((option) => {
            const active =
              !!value?.payment_method_id &&
              option.matchIds.includes(value.payment_method_id);

            return (
              <button
                key={option.key}
                type="button"
                onClick={() =>
                  updateField({
                    payment_method_id:
                      !required && active ? null : option.primaryId,
                  })
                }
                className={`h-8 px-3 rounded-[4px] text-xs font-medium border transition-colors ${
                  active
                    ? "bg-[#0073EA] border-[#0073EA] text-white"
                    : "bg-white border-[#C3C6D4] text-[#323338] hover:bg-[#E6E9EF]"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      );
    }

    const matchedOption = paymentOptions.find(
      (o) =>
        value?.payment_method_id && o.matchIds.includes(value.payment_method_id)
    );

    return (
      <Select
        value={matchedOption?.primaryId || (required ? "" : "none")}
        onValueChange={(v) =>
          updateField({ payment_method_id: v === "none" ? null : v })
        }
      >
        <SelectTrigger className="h-9 rounded-[4px] border-[#C3C6D4] bg-white text-[#323338]">
          <SelectValue placeholder="Selecione..." />
        </SelectTrigger>
        <SelectContent className="bg-white">
          {!required && <SelectItem value="none">Sem cobrança</SelectItem>}
          {paymentOptions.map((option) => (
            <SelectItem key={option.key} value={option.primaryId}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[13px] font-medium text-[#323338]">
          Ação de conclusão
        </label>
        {value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="text-xs font-medium text-[#0073EA] hover:underline"
          >
            Limpar
          </button>
        )}
      </div>

      {!serviceType ? (
        <div className="rounded-[4px] border border-dashed border-[#C3C6D4] bg-white px-3 py-4 text-center text-xs text-[#676879]">
          Selecione <strong>Entrega</strong> ou <strong>Coleta</strong> para definir a ação do agente.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2">
            {availableActions.map((meta) => {
              const tile = STATUS_TILE_STYLE[meta.value];
              const selected = value?.action === meta.value;

              return (
                <button
                  key={meta.value}
                  type="button"
                  onClick={() => handleToggleAction(meta.value)}
                  className={`flex items-center justify-between gap-2 h-10 px-3 rounded-[4px] border text-left transition-colors ${
                    selected
                      ? tile.activeBg
                      : `bg-white border-[#C3C6D4] border-l-4 ${tile.accentBar} text-[#323338] hover:bg-[#ECEEF5]`
                  }`}
                >
                  <span className="text-[13px] font-semibold truncate">
                    {meta.shortLabel}
                  </span>
                  <span
                    className={`text-xs shrink-0 ${
                      selected ? "text-white/90" : "text-[#676879]"
                    }`}
                  >
                    {tile.hint}
                  </span>
                </button>
              );
            })}
          </div>

          {value && (
            <div className="rounded-[4px] border border-[#D0D4E4] bg-white p-3 space-y-3">
              <p className="text-xs text-[#676879]">
                {COMPLETION_ACTIONS[value.action].description}
              </p>

              {value.action === "somente_entregar" && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#323338]">
                    Forma de pagamento antecipado
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {PREPAID_METHOD_OPTIONS.map((opt) => {
                      const active = value.prepaid_method === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => handlePrepaidToggle(opt.key)}
                          className={`h-8 px-3 rounded-[4px] text-xs font-medium border transition-colors ${
                            active
                              ? "bg-[#00C875] border-[#00C875] text-white"
                              : "bg-white border-[#C3C6D4] text-[#323338] hover:bg-[#E6E9EF]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {value.action === "troca" && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#323338]">
                      O que retirar na troca
                    </label>
                    <Input
                      value={value.swap_note || ""}
                      onChange={(e) => updateField({ swap_note: e.target.value })}
                      placeholder="Ex: Retirar 2 toners vazios HP 664"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#323338]">
                      Pagamento de diferença (opcional)
                    </label>
                    {renderPaymentSelector(false)}
                  </div>
                </div>
              )}

              {value.action === "entrega_receber" && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#323338]">
                    Forma de pagamento sugerida <span className="text-[#E2445C]">*</span>
                  </label>
                  {renderPaymentSelector(true)}
                </div>
              )}

              {value.action === "recolher_itens" && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#323338]">
                      Atalhos rápidos
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {COLLECTION_ITEM_PRESETS.map((preset) => {
                        const active =
                          (value.collected_items || "").trim().toLowerCase() ===
                          preset.toLowerCase();
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() =>
                              updateField({
                                collected_items: active ? "" : preset,
                              })
                            }
                            className={`h-8 px-3 rounded-[4px] text-xs font-medium border transition-colors ${
                              active
                                ? "bg-[#579BFC] border-[#579BFC] text-white"
                                : "bg-white border-[#C3C6D4] text-[#323338] hover:bg-[#E6E9EF]"
                            }`}
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#323338]">
                      Itens a coletar <span className="text-[#E2445C]">*</span>
                    </label>
                    <Input
                      value={value.collected_items || ""}
                      onChange={(e) => updateField({ collected_items: e.target.value })}
                      placeholder="Ex: 3 caixas de arquivo, 1 impressora HP"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
