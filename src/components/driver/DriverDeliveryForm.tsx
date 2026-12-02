import { useState } from "react";
import { ArrowLeftRight, CheckCircle2, CreditCard, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import type { DriverService, PaymentMethodOption } from "@/types/driver";
import type { CompressedImageResult } from "@/utils/imageCompression";
import { getBrowserCoordinates } from "@/utils/imageCompression";
import {
  COMPLETION_ACTIONS,
  getPaymentMethodName,
  getPrepaidMethodMeta,
  parseCompletionTemplate,
} from "@/utils/completionTemplate";
import { PhotoProofPicker } from "./PhotoProofPicker";

const NO_PAYMENT_VALUE = "__none__";

interface DriverDeliveryFormProps {
  token: string;
  service: DriverService;
  paymentMethods: PaymentMethodOption[];
  onSuccess: () => void;
  onCancel: () => void;
}

export const DriverDeliveryForm = ({
  token,
  service,
  paymentMethods,
  onSuccess,
  onCancel,
}: DriverDeliveryFormProps) => {
  const { toast } = useToast();
  const template = parseCompletionTemplate(service.completion_template);
  const action = template?.action ?? null;

  const isPrepaidOnly = action === "somente_entregar";
  const isSwap = action === "troca";
  const isCollectPayment = action === "entrega_receber";

  const suggestedPaymentName = getPaymentMethodName(
    template?.payment_method_id,
    paymentMethods,
    action
  );
  const prepaidMeta = getPrepaidMethodMeta(template?.prepaid_method);
  const prepaidDisplay = prepaidMeta?.summaryText || template?.payment_note || null;

  // Só pré-seleciona se o método sugerido existir entre os métodos ativos
  const initialPaymentId =
    !isPrepaidOnly &&
    template?.payment_method_id &&
    paymentMethods.some((m) => m.id === template.payment_method_id)
      ? template.payment_method_id
      : "";

  const initialObservations =
    isSwap && template?.swap_note ? `Troca - retirar: ${template.swap_note}` : "";

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [responsibleName, setResponsibleName] = useState("");
  const [paymentMethodId, setPaymentMethodId] = useState(initialPaymentId);
  const [paymentError, setPaymentError] = useState(false);
  const [observations, setObservations] = useState(initialObservations);
  const [photo, setPhoto] = useState<CompressedImageResult | null>(null);

  const selectedMethodName = getPaymentMethodName(paymentMethodId, paymentMethods, action);
  const isUsingSuggestedPayment =
    !!template?.payment_method_id &&
    (paymentMethodId === template.payment_method_id ||
      (suggestedPaymentName === "CARTÃO" && selectedMethodName === "CARTÃO"));

  const confirmLabel =
    action && COMPLETION_ACTIONS[action]
      ? COMPLETION_ACTIONS[action].confirmButtonLabel
      : "Confirmar";

  const handlePaymentChange = (val: string) => {
    setPaymentMethodId(val === NO_PAYMENT_VALUE ? "" : val);
    if (paymentError && val && val !== NO_PAYMENT_VALUE) {
      setPaymentError(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!responsibleName.trim()) {
      toast({
        variant: "destructive",
        title: "Campo obrigatório",
        description: "Informe o nome de quem recebeu a entrega.",
      });
      return;
    }

    if (isCollectPayment && paymentMethods.length > 0 && !paymentMethodId) {
      setPaymentError(true);
      toast({
        variant: "destructive",
        title: "Forma de pagamento obrigatória",
        description: "Selecione a forma de pagamento recebida na entrega.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const coords = await getBrowserCoordinates();
      const res = await fetch("/api/driver/complete-delivery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          service_id: service.id,
          responsible_name: responsibleName.trim(),
          payment_method_id: isPrepaidOnly ? null : paymentMethodId || null,
          observations: observations.trim() || null,
          photo_base64: photo?.base64 || null,
          photo_mime_type: photo?.mimeType || null,
          ...(coords || {}),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Não foi possível registrar a entrega.");
      }

      toast({
        title: "Entrega confirmada!",
        description: `Serviço #${service.service_id} finalizado com sucesso.`,
      });
      onSuccess();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Verifique sua conexão e tente novamente.";
      toast({
        variant: "destructive",
        title: "Erro ao registrar entrega",
        description: message,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Banner contextual antes dos campos (HIG: Clarity) */}
      {isPrepaidOnly && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 flex items-start gap-2.5 text-emerald-950">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5 text-sm">
            <p className="font-semibold">
              Já pago{prepaidDisplay ? ` — ${prepaidDisplay}` : " — somente entregar"}
            </p>
            <p className="text-xs text-emerald-800">
              Não é necessário cobrar pagamento. Apenas confirme o recebimento.
            </p>
          </div>
        </div>
      )}

      {isSwap && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 flex items-start gap-2.5 text-blue-950">
          <ArrowLeftRight className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
          <div className="space-y-1.5 text-sm flex-1 min-w-0">
            <p className="font-semibold">Troca de item</p>
            {template?.swap_note && (
              <div className="rounded-lg bg-white/80 border border-blue-100 px-2.5 py-1.5 text-xs text-blue-900">
                <span className="font-semibold">Retirar ao sair: </span>
                <span>{template.swap_note}</span>
              </div>
            )}
            {(suggestedPaymentName || template?.payment_note) && (
              <p className="text-xs text-blue-800">
                {suggestedPaymentName
                  ? `Pagamento sugerido: ${suggestedPaymentName} (opcional)`
                  : "Pagamento opcional"}
                {template?.payment_note ? ` — ${template.payment_note}` : ""}
              </p>
            )}
          </div>
        </div>
      )}

      {isCollectPayment && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 flex items-start gap-2.5 text-amber-950">
          <CreditCard className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5 text-sm">
            <p className="font-semibold">Cobrar na entrega</p>
            <p className="text-xs text-amber-800">
              {suggestedPaymentName
                ? `Sugestão: ${suggestedPaymentName} — pode alterar abaixo se necessário.`
                : "Selecione abaixo a forma de pagamento recebida."}
              {template?.payment_note ? ` (${template.payment_note})` : ""}
            </p>
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="driver-receiver-name" className="text-sm font-medium text-gray-800">
          Nome do recebedor *
        </label>
        <Input
          id="driver-receiver-name"
          value={responsibleName}
          onChange={(e) => setResponsibleName(e.target.value)}
          placeholder="Quem recebeu?"
          className="h-12 text-base"
          required
          disabled={isSubmitting}
        />
      </div>

      {!isPrepaidOnly && paymentMethods.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label className="text-sm font-medium text-gray-800">
              {isCollectPayment
                ? "Forma de pagamento *"
                : "Forma de pagamento (se aplicável)"}
            </label>
            {isUsingSuggestedPayment && (
              <Badge
                variant="secondary"
                className="text-[11px] bg-blue-50 text-blue-700 border border-blue-200"
              >
                Sugerido pelo admin
              </Badge>
            )}
          </div>
          <Select
            value={paymentMethodId || (isCollectPayment ? "" : NO_PAYMENT_VALUE)}
            onValueChange={handlePaymentChange}
            disabled={isSubmitting}
          >
            <SelectTrigger
              className={`h-12 text-base ${
                paymentError ? "border-red-500 ring-1 ring-red-500" : ""
              }`}
              aria-invalid={paymentError}
            >
              <SelectValue
                placeholder={
                  isCollectPayment
                    ? "Selecione a forma de pagamento"
                    : "Selecione (opcional)"
                }
              />
            </SelectTrigger>
            <SelectContent className="bg-white">
              {!isCollectPayment && (
                <SelectItem value={NO_PAYMENT_VALUE}>
                  Sem cobrança / Não se aplica
                </SelectItem>
              )}
              {paymentMethods.map((method) => (
                <SelectItem key={method.id} value={method.id}>
                  {method.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {paymentError && (
            <p className="text-xs font-medium text-red-600">
              Selecione a forma de pagamento recebida.
            </p>
          )}
        </div>
      )}

      {isCollectPayment && paymentMethods.length === 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-800">
          Nenhuma forma de pagamento ativa cadastrada no sistema.
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="driver-delivery-obs" className="text-sm font-medium text-gray-800">
          Observações (opcional)
        </label>
        <Textarea
          id="driver-delivery-obs"
          value={observations}
          onChange={(e) => setObservations(e.target.value)}
          placeholder="Alguma anotação sobre a entrega..."
          rows={2}
          className="text-base resize-none"
          disabled={isSubmitting}
        />
      </div>

      <PhotoProofPicker value={photo} onChange={setPhoto} disabled={isSubmitting} />

      <div className="sticky bottom-0 bg-white pt-3 pb-1 border-t border-gray-100 grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant="outline"
          className="h-12 text-base"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          className="h-12 text-sm sm:text-base bg-green-600 hover:bg-green-700 text-white px-2.5 leading-tight whitespace-normal text-center"
          disabled={isSubmitting}
        >
          {isSubmitting && <Loader2 className="mr-1.5 h-4 w-4 animate-spin shrink-0" />}
          <span>{confirmLabel}</span>
        </Button>
      </div>
    </form>
  );
};
