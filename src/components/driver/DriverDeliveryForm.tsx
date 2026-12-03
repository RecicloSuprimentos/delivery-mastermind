import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Info,
  Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import type { DriverService, PaymentMethodOption } from "@/types/driver";
import type { CompressedImageResult } from "@/utils/imageCompression";
import { getBrowserCoordinates } from "@/utils/imageCompression";
import {
  COMPLETION_ACTIONS,
  classifyDriverPaymentMethods,
  evaluateDeliveryPaymentState,
  getPaymentMethodName,
  getPrepaidMethodMeta,
  isCardPaymentMethod,
  parseCompletionTemplate,
  stripObservationPrefix,
} from "@/utils/completionTemplate";
import { PhotoProofPicker } from "./PhotoProofPicker";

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
  const suggestedIsUnifiedCard =
    (isCollectPayment || isSwap) && suggestedPaymentName === "CARTÃO";

  const prepaidMeta = getPrepaidMethodMeta(template?.prepaid_method);
  const prepaidDisplay = prepaidMeta?.summaryText || template?.payment_note || null;
  const extraAdminObs = stripObservationPrefix(
    service.observations,
    template,
    paymentMethods
  );

  const { primaryMethods, exceptionMethods } =
    classifyDriverPaymentMethods(paymentMethods);

  // Quando o admin sugere "CARTÃO" genérico, NÃO pré-seleciona Crédito às cegas — obriga toque entre Crédito/Débito
  const initialPaymentId =
    !isPrepaidOnly &&
    !suggestedIsUnifiedCard &&
    template?.payment_method_id &&
    paymentMethods.some((m) => m.id === template.payment_method_id)
      ? template.payment_method_id
      : "";

  const initialExceptionOpen =
    !!initialPaymentId &&
    exceptionMethods.some((m) => m.id === initialPaymentId);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [responsibleName, setResponsibleName] = useState("");
  const [paymentMethodId, setPaymentMethodId] = useState(initialPaymentId);
  const [prepaidExceptionOpen, setPrepaidExceptionOpen] = useState(false);
  const [showExceptionMethods, setShowExceptionMethods] =
    useState(initialExceptionOpen);
  const [swapCompleted, setSwapCompleted] = useState(true);
  const [paymentError, setPaymentError] = useState(false);
  const [obsError, setObsError] = useState(false);
  const [observations, setObservations] = useState("");
  const [photo, setPhoto] = useState<CompressedImageResult | null>(null);

  const paymentActive = !isPrepaidOnly || prepaidExceptionOpen;
  const effectivePaymentId = paymentActive ? paymentMethodId : "";

  const paymentEvaluation = evaluateDeliveryPaymentState(
    template,
    effectivePaymentId,
    paymentMethods
  );

  const requiresObservations =
    paymentEvaluation.isPaymentException ||
    (isSwap && !swapCompleted) ||
    (isPrepaidOnly && prepaidExceptionOpen);

  const confirmLabel =
    action && COMPLETION_ACTIONS[action]
      ? COMPLETION_ACTIONS[action].confirmButtonLabel
      : "Confirmar";

  const handleSelectPayment = (id: string) => {
    setPaymentMethodId(id);
    if (paymentError && id) {
      setPaymentError(false);
    }
  };

  const handleTogglePrepaidException = () => {
    const next = !prepaidExceptionOpen;
    setPrepaidExceptionOpen(next);
    if (!next) {
      setPaymentMethodId("");
      setPaymentError(false);
      setObsError(false);
    } else {
      setShowExceptionMethods(true);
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

    if (
      (isCollectPayment || (isPrepaidOnly && prepaidExceptionOpen)) &&
      paymentMethods.length > 0 &&
      !effectivePaymentId
    ) {
      setPaymentError(true);
      toast({
        variant: "destructive",
        title: "Forma de pagamento obrigatória",
        description: suggestedIsUnifiedCard
          ? "Selecione se o cartão foi Crédito ou Débito (ou outra forma)."
          : "Selecione a forma de pagamento recebida na entrega.",
      });
      return;
    }

    if (requiresObservations && !observations.trim()) {
      setObsError(true);
      toast({
        variant: "destructive",
        title: "Observação obrigatória",
        description:
          isSwap && !swapCompleted
            ? "Explique por que não foi possível retirar o item da troca."
            : "Descreva o motivo da alteração do pagamento (ex: autorizado pelo suporte).",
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
          payment_method_id: effectivePaymentId || null,
          observations: observations.trim() || null,
          ...(isSwap ? { swap_completed: swapCompleted } : {}),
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
        err instanceof Error
          ? err.message
          : "Verifique sua conexão e tente novamente.";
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
      {/* Banner contextual do cenário */}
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
                <span className="font-semibold">Retirar no local: </span>
                <span>{template.swap_note}</span>
              </div>
            )}
            {(suggestedPaymentName || template?.payment_note) && (
              <p className="text-xs text-blue-800">
                {suggestedPaymentName
                  ? `Diferença prevista: ${suggestedPaymentName} (opcional)`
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
              {suggestedIsUnifiedCard
                ? "Previsto: CARTÃO — selecione abaixo se foi Crédito ou Débito."
                : suggestedPaymentName
                ? `Previsto: ${suggestedPaymentName} — altere abaixo se o cliente pagou de outra forma.`
                : "Selecione abaixo a forma de pagamento recebida."}
            </p>
          </div>
        </div>
      )}

      {/* Observações adicionais do admin visíveis dentro do modal */}
      {extraAdminObs && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 flex items-start gap-2 text-xs text-gray-800">
          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <span className="font-semibold text-amber-900 block">
              Instrução adicional:
            </span>
            <span className="whitespace-pre-wrap break-words">{extraAdminObs}</span>
          </div>
        </div>
      )}

      {/* Confirmação explícita da retirada na Troca */}
      {isSwap && (
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-gray-800">
            Confirmação da troca *
          </label>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => {
                setSwapCompleted(true);
                if (!paymentEvaluation.isPaymentException) setObsError(false);
              }}
              disabled={isSubmitting}
              className={`h-11 px-3 rounded-xl border text-left text-sm font-medium flex items-center gap-2 transition-colors ${
                swapCompleted
                  ? "bg-blue-600 border-blue-600 text-white"
                  : "bg-white border-gray-300 text-gray-800"
              }`}
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>
                Entreguei o produto e retirei{template?.swap_note ? `: ${template.swap_note}` : " o item"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSwapCompleted(false)}
              disabled={isSubmitting}
              className={`h-11 px-3 rounded-xl border text-left text-sm font-medium flex items-center gap-2 transition-colors ${
                !swapCompleted
                  ? "bg-amber-600 border-amber-600 text-white"
                  : "bg-white border-gray-300 text-gray-800"
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Não foi possível retirar o item usado</span>
            </button>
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

      {isPrepaidOnly && paymentMethods.length > 0 && (
        <div>
          <button
            type="button"
            onClick={handleTogglePrepaidException}
            disabled={isSubmitting}
            className="text-xs font-semibold text-blue-700 hover:underline flex items-center gap-1"
          >
            {prepaidExceptionOpen
              ? "Cancelar cobrança inesperada (voltar para Já pago)"
              : "Houve alteração e recebeu pagamento no local?"}
          </button>
        </div>
      )}

      {paymentActive && paymentMethods.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label className="text-sm font-medium text-gray-800">
              {isCollectPayment || (isPrepaidOnly && prepaidExceptionOpen)
                ? "Forma de pagamento recebida *"
                : "Forma de pagamento (se aplicável)"}
            </label>

            {paymentEvaluation.paymentChanged ? (
              <Badge className="text-[11px] bg-amber-100 text-amber-800 hover:bg-amber-100 border border-amber-300">
                Alterado (previsto: {paymentEvaluation.expectedPaymentLabel})
              </Badge>
            ) : suggestedPaymentName && effectivePaymentId ? (
              <Badge
                variant="secondary"
                className="text-[11px] bg-blue-50 text-blue-700 border border-blue-200"
              >
                Conforme previsto
              </Badge>
            ) : null}
          </div>

          {suggestedIsUnifiedCard && !effectivePaymentId && (
            <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
              Toque em <strong>Cartão Crédito</strong> ou <strong>Cartão Débito</strong> (ou outra forma caso tenha mudado):
            </p>
          )}

          {/* Opções rápidas presenciais */}
          <div
            className={`grid gap-2 ${
              primaryMethods.length >= 2 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-1"
            }`}
          >
            {!isCollectPayment && !(isPrepaidOnly && prepaidExceptionOpen) && (
              <button
                type="button"
                onClick={() => handleSelectPayment("")}
                disabled={isSubmitting}
                className={`h-11 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                  !effectivePaymentId
                    ? "bg-gray-800 border-gray-800 text-white"
                    : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
                }`}
              >
                Sem cobrança
              </button>
            )}

            {primaryMethods.map((method) => {
              const selected = effectivePaymentId === method.id;
              const highlightCard =
                suggestedIsUnifiedCard &&
                !effectivePaymentId &&
                isCardPaymentMethod(method.name);

              return (
                <button
                  key={method.id}
                  type="button"
                  onClick={() => handleSelectPayment(method.id)}
                  disabled={isSubmitting}
                  className={`h-11 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                    selected
                      ? "bg-primary border-primary text-white"
                      : highlightCard
                      ? "bg-amber-50 border-amber-400 text-amber-950 hover:bg-amber-100"
                      : paymentError
                      ? "bg-white border-red-400 text-gray-800 hover:bg-red-50/40"
                      : "bg-white border-gray-300 text-gray-800 hover:bg-gray-50"
                  }`}
                >
                  {method.name}
                </button>
              );
            })}
          </div>

          {/* Formas de exceção (PIX, Boleto, Suporte) */}
          {exceptionMethods.length > 0 && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowExceptionMethods((prev) => !prev)}
                disabled={isSubmitting}
                className="inline-flex items-center gap-1 text-xs font-semibold text-gray-600 hover:text-gray-900"
              >
                {showExceptionMethods ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                <span>Outra forma / Exceção (PIX, Suporte...)</span>
              </button>

              {showExceptionMethods && (
                <div className="flex flex-wrap gap-2 rounded-xl border border-amber-200 bg-amber-50/50 p-2.5">
                  {exceptionMethods.map((method) => {
                    const selected = effectivePaymentId === method.id;
                    return (
                      <button
                        key={method.id}
                        type="button"
                        onClick={() => handleSelectPayment(method.id)}
                        disabled={isSubmitting}
                        className={`h-10 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                          selected
                            ? "bg-amber-600 border-amber-600 text-white"
                            : "bg-white border-amber-300 text-amber-950 hover:bg-amber-100"
                        }`}
                      >
                        {method.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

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
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="driver-delivery-obs" className="text-sm font-medium text-gray-800">
            {requiresObservations
              ? "Motivo da alteração / Observações *"
              : "Observações (opcional)"}
          </label>
          {requiresObservations && (
            <span className="text-[11px] font-semibold text-amber-700">
              Obrigatório
            </span>
          )}
        </div>
        <Textarea
          id="driver-delivery-obs"
          value={observations}
          onChange={(e) => {
            setObservations(e.target.value);
            if (obsError && e.target.value.trim()) setObsError(false);
          }}
          placeholder={
            isSwap && !swapCompleted
              ? "Explique por que o item da troca não foi retirado..."
              : requiresObservations
              ? "Ex: Cliente pagou via PIX após falar com o suporte (Lucas)..."
              : "Alguma anotação sobre a entrega..."
          }
          rows={2}
          required={requiresObservations}
          aria-invalid={obsError}
          className={`text-base resize-none ${
            obsError ? "border-red-500 ring-1 ring-red-500" : ""
          }`}
          disabled={isSubmitting}
        />
        {obsError && (
          <p className="text-xs font-medium text-red-600">
            Descreva o ocorrido neste campo para concluir com alteração.
          </p>
        )}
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
