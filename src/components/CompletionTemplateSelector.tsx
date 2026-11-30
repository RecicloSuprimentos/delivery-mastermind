import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, CheckCircle2, CreditCard, Package, Zap } from "lucide-react";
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

const ACTION_ICONS: Record<CompletionTemplateAction, typeof CheckCircle2> = {
  somente_entregar: CheckCircle2,
  troca: ArrowLeftRight,
  entrega_receber: CreditCard,
  recolher_itens: Package,
};

/**
 * Seletor administrativo de ação pré-configurada de conclusão para o agente em rota.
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

  const currentAction = value?.action ?? "none";

  const handleActionChange = (selected: string) => {
    if (selected === "none") {
      onChange(null);
      return;
    }

    const action = selected as CompletionTemplateAction;
    if (!isTemplateActionCompatible(action, serviceType)) return;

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

  const selectedMeta =
    currentAction !== "none"
      ? COMPLETION_ACTIONS[currentAction as CompletionTemplateAction]
      : null;

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Zap className="h-4 w-4 text-amber-500 shrink-0" />
          <label className="text-sm font-medium text-slate-900">
            Ação de Conclusão
          </label>
        </div>
        <span className="text-xs text-slate-500">Pré-configurar para o agente</span>
      </div>

      <Select
        value={currentAction}
        onValueChange={handleActionChange}
        disabled={!serviceType}
      >
        <SelectTrigger className="bg-white">
          <SelectValue
            placeholder={
              serviceType
                ? "Selecione uma ação rápida (opcional)"
                : "Selecione Coleta ou Entrega acima primeiro"
            }
          />
        </SelectTrigger>
        <SelectContent className="bg-white">
          <SelectItem value="none">Nenhuma (padrão livre)</SelectItem>
          {COMPLETION_ACTION_LIST.map((meta) => {
            const Icon = ACTION_ICONS[meta.value];
            const disabled = !isTemplateActionCompatible(meta.value, serviceType);
            return (
              <SelectItem key={meta.value} value={meta.value} disabled={disabled}>
                <span className="inline-flex items-center gap-2">
                  <Icon className="h-3.5 w-3.5 text-slate-600" />
                  <span>{meta.label}</span>
                </span>
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>

      {selectedMeta && (
        <p className="text-xs text-slate-600 leading-relaxed">
          {selectedMeta.description}
        </p>
      )}

      {value?.action === "somente_entregar" && (
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-700">
            Detalhe do pagamento antecipado (opcional)
          </label>
          <Input
            value={value.payment_note || ""}
            onChange={(e) => updateField({ payment_note: e.target.value })}
            placeholder="Ex: Já pago por PIX, link de pagamento ou boleto"
            className="bg-white"
          />
        </div>
      )}

      {value?.action === "troca" && (
        <div className="space-y-2.5 pt-1 border-t border-slate-200/80">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700">
              Descrição do que retirar
            </label>
            <Input
              value={value.swap_note || ""}
              onChange={(e) => updateField({ swap_note: e.target.value })}
              placeholder="Ex: Retirar 2 toners vazios HP 664"
              className="bg-white"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Forma de pagamento (opcional)
              </label>
              <Select
                value={value.payment_method_id || "none"}
                onValueChange={(v) =>
                  updateField({ payment_method_id: v === "none" ? null : v })
                }
              >
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder="Nenhuma" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="none">Sem cobrança</SelectItem>
                  {paymentMethods.map((method) => (
                    <SelectItem key={method.id} value={method.id}>
                      {method.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Observação de pagamento (opcional)
              </label>
              <Input
                value={value.payment_note || ""}
                onChange={(e) => updateField({ payment_note: e.target.value })}
                placeholder="Ex: Cobrar diferença R$ 15,00"
                className="bg-white"
              />
            </div>
          </div>
        </div>
      )}

      {value?.action === "entrega_receber" && (
        <div className="space-y-2.5 pt-1 border-t border-slate-200/80">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Forma de pagamento sugerida *
              </label>
              <Select
                value={value.payment_method_id || ""}
                onValueChange={(v) => updateField({ payment_method_id: v })}
              >
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder="Selecione a forma..." />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  {paymentMethods.map((method) => (
                    <SelectItem key={method.id} value={method.id}>
                      {method.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {paymentMethods.length === 0 && (
                <p className="text-[11px] text-amber-700">
                  Cadastre formas de pagamento em Configurações.
                </p>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700">
                Observação de pagamento (opcional)
              </label>
              <Input
                value={value.payment_note || ""}
                onChange={(e) => updateField({ payment_note: e.target.value })}
                placeholder="Ex: Levar maquininha / troco p/ R$ 100"
                className="bg-white"
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Virá pré-selecionada para o agente, que poderá alterar para outra opção no momento da entrega.
          </p>
        </div>
      )}

      {value?.action === "recolher_itens" && (
        <div className="space-y-1.5 pt-1 border-t border-slate-200/80">
          <label className="text-xs font-medium text-slate-700">
            Itens a coletar *
          </label>
          <Input
            value={value.collected_items || ""}
            onChange={(e) => updateField({ collected_items: e.target.value })}
            placeholder="Ex: 3 caixas de arquivo, 1 impressora HP"
            className="bg-white"
          />
          <p className="text-[11px] text-slate-500">
            Pré-preencherá o campo de itens coletados para o agente conferir ou editar.
          </p>
        </div>
      )}
    </div>
  );
};
