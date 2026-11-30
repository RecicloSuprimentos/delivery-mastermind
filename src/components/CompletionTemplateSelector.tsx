import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  CreditCard,
  Package,
  Zap,
} from "lucide-react";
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
} from "@/types/driver";
import {
  COMPLETION_ACTIONS,
  COMPLETION_ACTION_LIST,
  isTemplateActionCompatible,
} from "@/utils/completionTemplate";

interface CompletionTemplateSelectorProps {
  serviceType: "coleta" | "entrega" | null;
  value: CompletionTemplate | null;
  onChange: (value: CompletionTemplate | null) => void;
}

interface ActionTheme {
  Icon: typeof CheckCircle2;
  subtitle: string;
  activeCard: string;
  activeIcon: string;
  panelBorder: string;
}

const ACTION_THEMES: Record<CompletionTemplateAction, ActionTheme> = {
  somente_entregar: {
    Icon: CheckCircle2,
    subtitle: "Já pago (PIX / boleto)",
    activeCard:
      "border-vibe-done bg-vibe-done/10 ring-2 ring-vibe-done/30 text-slate-900",
    activeIcon: "bg-vibe-done text-white",
    panelBorder: "border-vibe-done/40 bg-vibe-done/5",
  },
  troca: {
    Icon: ArrowLeftRight,
    subtitle: "Deixar e retirar",
    activeCard:
      "border-vibe-purple bg-vibe-purple/10 ring-2 ring-vibe-purple/30 text-slate-900",
    activeIcon: "bg-vibe-purple text-white",
    panelBorder: "border-vibe-purple/40 bg-vibe-purple/5",
  },
  entrega_receber: {
    Icon: CreditCard,
    subtitle: "Cobrar na entrega",
    activeCard:
      "border-vibe-working bg-vibe-working/15 ring-2 ring-vibe-working/30 text-slate-900",
    activeIcon: "bg-vibe-working text-white",
    panelBorder: "border-vibe-working/50 bg-vibe-working/5",
  },
  recolher_itens: {
    Icon: Package,
    subtitle: "Descrever itens da coleta",
    activeCard:
      "border-vibe-blue bg-vibe-blue/10 ring-2 ring-vibe-blue/30 text-slate-900",
    activeIcon: "bg-vibe-blue text-white",
    panelBorder: "border-vibe-blue/40 bg-vibe-blue/5",
  },
};

/**
 * Seletor visual de ação rápida de conclusão estilo monday.com Vibe.
 */
export const CompletionTemplateSelector = ({
  serviceType,
  value,
  onChange,
}: CompletionTemplateSelectorProps) => {
  const { data: paymentMethods = [] } = useQuery({
    queryKey: ["activePaymentMethods"],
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

  const availableActions = COMPLETION_ACTION_LIST.filter((meta) =>
    isTemplateActionCompatible(meta.value, serviceType)
  );

  const handleToggleAction = (action: CompletionTemplateAction) => {
    if (value?.action === action) {
      onChange(null);
      return;
    }

    onChange({
      action,
      swap_note: action === "troca" ? value?.swap_note || "" : null,
      payment_method_id:
        action === "troca" || action === "entrega_receber"
          ? value?.payment_method_id || null
          : null,
      payment_note:
        action === "somente_entregar" || action === "troca" || action === "entrega_receber"
          ? value?.payment_note || ""
          : null,
      collected_items: action === "recolher_itens" ? value?.collected_items || "" : null,
    });
  };

  const updateField = (patch: Partial<CompletionTemplate>) => {
    if (!value) return;
    onChange({ ...value, ...patch });
  };

  const renderPaymentSelector = (required: boolean) => {
    if (paymentMethods.length === 0) {
      return (
        <p className="text-xs text-[#b86d00] bg-vibe-working/15 rounded-lg px-2.5 py-2">
          Cadastre formas de pagamento ativas em Configurações.
        </p>
      );
    }

    // Até 8 métodos: chips de 1 clique; acima disso: Select para manter a tela limpa
    if (paymentMethods.length <= 8) {
      return (
        <div className="flex flex-wrap gap-1.5">
          {!required && (
            <button
              type="button"
              onClick={() => updateField({ payment_method_id: null })}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold border transition-all ${
                !value?.payment_method_id
                  ? "bg-slate-800 text-white border-slate-800 shadow-sm"
                  : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
              }`}
            >
              Sem cobrança
            </button>
          )}

          {paymentMethods.map((method) => {
            const active = value?.payment_method_id === method.id;
            const activePillClass =
              value?.action === "troca"
                ? "bg-vibe-purple text-white border-vibe-purple shadow-sm"
                : "bg-vibe-working text-white border-vibe-working shadow-sm";

            return (
              <button
                key={method.id}
                type="button"
                onClick={() =>
                  updateField({
                    payment_method_id: !required && active ? null : method.id,
                  })
                }
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border transition-all ${
                  active
                    ? activePillClass
                    : "bg-white text-slate-700 border-slate-200 hover:border-slate-400"
                }`}
              >
                {active && <Check className="h-3 w-3 stroke-[3]" />}
                <span>{method.name}</span>
              </button>
            );
          })}
        </div>
      );
    }

    return (
      <Select
        value={value?.payment_method_id || (required ? "" : "none")}
        onValueChange={(v) =>
          updateField({ payment_method_id: v === "none" ? null : v })
        }
      >
        <SelectTrigger className="bg-white">
          <SelectValue placeholder="Selecione a forma..." />
        </SelectTrigger>
        <SelectContent className="bg-white">
          {!required && <SelectItem value="none">Sem cobrança</SelectItem>}
          {paymentMethods.map((method) => (
            <SelectItem key={method.id} value={method.id}>
              {method.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  };

  const activeTheme = value?.action ? ACTION_THEMES[value.action] : null;

  return (
    <div className="rounded-xl bg-vibe-bg/80 border border-slate-200/80 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
          <Zap className="h-3.5 w-3.5 text-vibe-working" />
          <span>4. Ação de Conclusão</span>
        </div>
        {value ? (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 underline underline-offset-2"
          >
            Usar padrão livre
          </button>
        ) : (
          <span className="text-[11px] text-slate-500">Opcional (1 clique)</span>
        )}
      </div>

      {!serviceType ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-4 text-center text-xs text-slate-500">
          Selecione <strong>Entrega</strong> ou <strong>Coleta</strong> para escolher uma ação rápida para o agente.
        </div>
      ) : (
        <>
          <div
            className={`grid gap-2 ${
              availableActions.length > 1
                ? "grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3"
                : "grid-cols-1"
            }`}
          >
            {availableActions.map((meta) => {
              const theme = ACTION_THEMES[meta.value];
              const Icon = theme.Icon;
              const selected = value?.action === meta.value;

              return (
                <button
                  key={meta.value}
                  type="button"
                  onClick={() => handleToggleAction(meta.value)}
                  className={`flex items-center sm:flex-col sm:items-start lg:flex-row lg:items-center xl:flex-col xl:items-start gap-2.5 rounded-xl border-2 p-2.5 text-left transition-all duration-150 ${
                    selected
                      ? theme.activeCard
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70"
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                      selected
                        ? theme.activeIcon
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 leading-tight">
                      {meta.shortLabel}
                    </div>
                    <div className="text-[11px] text-slate-500 leading-tight mt-0.5">
                      {theme.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {value && activeTheme && (
            <div
              className={`rounded-xl border p-3 space-y-2.5 transition-colors ${activeTheme.panelBorder}`}
            >
              <p className="text-xs text-slate-600 leading-relaxed">
                {COMPLETION_ACTIONS[value.action].description}
              </p>

              {value.action === "somente_entregar" && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Detalhe do pagamento antecipado (opcional)
                  </label>
                  <Input
                    value={value.payment_note || ""}
                    onChange={(e) => updateField({ payment_note: e.target.value })}
                    placeholder="Ex: Já pago por PIX ou link"
                    className="bg-white border-slate-200"
                  />
                </div>
              )}

              {value.action === "troca" && (
                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">
                      O que retirar na troca
                    </label>
                    <Input
                      value={value.swap_note || ""}
                      onChange={(e) => updateField({ swap_note: e.target.value })}
                      placeholder="Ex: Retirar 2 toners vazios HP 664"
                      className="bg-white border-slate-200"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Pagamento de diferença (opcional)
                    </label>
                    {renderPaymentSelector(false)}
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">
                      Observação de cobrança (opcional)
                    </label>
                    <Input
                      value={value.payment_note || ""}
                      onChange={(e) => updateField({ payment_note: e.target.value })}
                      placeholder="Ex: Cobrar diferença de R$ 15,00"
                      className="bg-white border-slate-200"
                    />
                  </div>
                </div>
              )}

              {value.action === "entrega_receber" && (
                <div className="space-y-2.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Forma de pagamento sugerida *
                    </label>
                    {renderPaymentSelector(true)}
                    <p className="text-[11px] text-slate-500">
                      Virá marcada para o agente, que pode trocar na entrega se o cliente pagar de outra forma.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">
                      Observação de pagamento (opcional)
                    </label>
                    <Input
                      value={value.payment_note || ""}
                      onChange={(e) => updateField({ payment_note: e.target.value })}
                      placeholder="Ex: Levar maquininha / troco para R$ 100"
                      className="bg-white border-slate-200"
                    />
                  </div>
                </div>
              )}

              {value.action === "recolher_itens" && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Itens a coletar *
                  </label>
                  <Input
                    value={value.collected_items || ""}
                    onChange={(e) => updateField({ collected_items: e.target.value })}
                    placeholder="Ex: 3 caixas de arquivo, 1 impressora HP"
                    className="bg-white border-slate-200"
                  />
                  <p className="text-[11px] text-slate-500">
                    Pré-preencherá o formulário do agente para conferência ou edição.
                  </p>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
