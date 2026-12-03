import { useState } from "react";
import {
  ArrowLeftRight,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Info,
  Loader2,
  MapPin,
  Navigation,
  Package,
  Phone,
  Truck,
  X,
} from "lucide-react";
import { format, isValid } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  DriverStop,
  FailureReasonOption,
  PaymentMethodOption,
} from "@/types/driver";
import { DriverDeliveryForm } from "./DriverDeliveryForm";
import { DriverCollectionForm } from "./DriverCollectionForm";
import { DriverFailureForm } from "./DriverFailureForm";
import { useToast } from "@/hooks/use-toast";
import {
  getPaymentMethodName,
  getPrepaidMethodMeta,
  parseCompletionTemplate,
  stripObservationPrefix,
} from "@/utils/completionTemplate";

interface DriverServiceItemProps {
  token: string;
  stop: DriverStop;
  paymentMethods: PaymentMethodOption[];
  failureReasons: FailureReasonOption[];
  onUpdated: () => void;
}

function formatDateTime(value?: string | null): string {
  if (!value) return "";
  const d = new Date(value);
  if (!isValid(d)) return "";
  return format(d, "dd/MM 'às' HH:mm", { locale: ptBR });
}

export const DriverServiceItem = ({
  token,
  stop,
  paymentMethods,
  failureReasons,
  onUpdated,
}: DriverServiceItemProps) => {
  const { toast } = useToast();
  const { service } = stop;
  const [showNavDialog, setShowNavDialog] = useState(false);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [showFailureModal, setShowFailureModal] = useState(false);
  const [isStarting, setIsStarting] = useState(false);

  const isCompleted = service.status === "completed";
  const isCancelled = service.status === "cancelled";
  const isInTransit = service.status === "in-transit";
  const isFinished = isCompleted || isCancelled;
  const isCollection = service.type === "coleta";

  const statusBadge = (() => {
    if (isCompleted) {
      return (
        <Badge className="bg-green-100 text-green-800 hover:bg-green-100 border-green-200">
          {isCollection ? "Coletado" : "Entregue"}
        </Badge>
      );
    }
    if (isCancelled) {
      return (
        <Badge className="bg-red-100 text-red-800 hover:bg-red-100 border-red-200">
          Não realizado
        </Badge>
      );
    }
    if (isInTransit) {
      return (
        <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100 border-blue-200">
          Em deslocamento
        </Badge>
      );
    }
    return (
      <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 border-amber-200">
        Pendente
      </Badge>
    );
  })();

  const openNavigation = (app: "waze" | "google") => {
    const query =
      service.latitude && service.longitude
        ? `${service.latitude},${service.longitude}`
        : encodeURIComponent(service.address);

    if (app === "waze") {
      const q =
        service.latitude && service.longitude
          ? `ll=${service.latitude},${service.longitude}&navigate=yes`
          : `q=${encodeURIComponent(service.address)}&navigate=yes`;
      window.open(`https://waze.com/ul?${q}`, "_blank");
    } else {
      window.open(
        `https://www.google.com/maps/search/?api=1&query=${query}`,
        "_blank"
      );
    }
    setShowNavDialog(false);
  };

  const handleStartStop = async () => {
    setIsStarting(true);
    try {
      const res = await fetch("/api/driver/start-stop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, service_id: service.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Não foi possível iniciar deslocamento.");
      }
      toast({
        title: "Deslocamento iniciado",
        description: `Indo para ${service.customer_name}.`,
      });
      onUpdated();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Tente novamente.";
      toast({
        variant: "destructive",
        title: "Erro",
        description: message,
      });
    } finally {
      setIsStarting(false);
    }
  };

  const cleanPhone = (service.phone || "").replace(/\D/g, "");
  const proofPhotoUrl =
    service.completion_details?.podPhotoUrl ||
    service.failure_details?.podPhotoUrl ||
    null;

  const template = parseCompletionTemplate(service.completion_template);
  const suggestedPaymentName = getPaymentMethodName(
    template?.payment_method_id,
    paymentMethods,
    template?.action
  );
  const prepaidMeta = getPrepaidMethodMeta(template?.prepaid_method);
  const prepaidDisplay = prepaidMeta?.summaryText || template?.payment_note || null;
  const displayObservations = stripObservationPrefix(
    service.observations,
    template,
    paymentMethods
  );

  return (
    <>
      <div
        className={`bg-white rounded-2xl p-4 shadow-sm border transition-all ${
          isCompleted
            ? "border-green-200 bg-green-50/30"
            : isCancelled
            ? "border-red-200 bg-red-50/30"
            : isInTransit
            ? "border-blue-300 ring-1 ring-blue-200"
            : "border-gray-200"
        }`}
      >
        {/* Cabeçalho da parada */}
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                isCompleted
                  ? "bg-green-600 text-white"
                  : isCancelled
                  ? "bg-red-600 text-white"
                  : "bg-primary text-white"
              }`}
            >
              {isCompleted ? (
                <Check className="w-5 h-5" />
              ) : isCancelled ? (
                <X className="w-5 h-5" />
              ) : (
                stop.sequence_number
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {stop.position_label && (
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                    {stop.position_label}
                  </Badge>
                )}
                <Badge
                  variant="outline"
                  className={`text-[11px] font-bold ${
                    isCollection
                      ? "border-blue-300 text-blue-700 bg-blue-50"
                      : "border-emerald-300 text-emerald-700 bg-emerald-50"
                  }`}
                >
                  {isCollection ? "COLETA" : "ENTREGA"} #{service.service_id}
                </Badge>
              </div>
              <h3 className="text-base font-bold text-gray-900 mt-1 break-words">
                {service.customer_name}
              </h3>
            </div>
          </div>

          <div className="shrink-0">{statusBadge}</div>
        </div>

        {/* Endereço e detalhes */}
        <div className="space-y-2 text-sm text-gray-700 mb-3">
          <div className="flex items-start gap-2">
            <MapPin className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <div className="flex-1 break-words">
              <span className="font-medium text-gray-900">{service.address}</span>
              {service.complement && (
                <span className="block text-xs font-semibold text-gray-700 mt-0.5">
                  Complemento: {service.complement}
                </span>
              )}
            </div>
          </div>

          {service.time_window && (
            <div className="flex items-center gap-2 text-gray-700">
              <Clock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Janela: {service.time_window}</span>
            </div>
          )}

          {displayObservations && (
            <div className="flex items-start gap-2 bg-amber-50/80 border border-amber-200/80 rounded-xl p-2.5 text-gray-800">
              <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span className="text-sm whitespace-pre-wrap break-words">
                {displayObservations}
              </span>
            </div>
          )}

          {!isFinished && template && (
            <div
              className={`flex items-start gap-2 rounded-xl p-2.5 border text-sm ${
                template.action === "somente_entregar"
                  ? "bg-emerald-50/80 border-emerald-200 text-emerald-900"
                  : template.action === "entrega_receber"
                  ? "bg-slate-50 border-slate-200 text-slate-900"
                  : "bg-blue-50/80 border-blue-200 text-blue-900"
              }`}
            >
              {template.action === "somente_entregar" && (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span className="font-semibold">Já pago — somente entregar</span>
                    {prepaidDisplay && (
                      <span className="block text-xs text-emerald-800 mt-0.5">
                        {prepaidDisplay}
                      </span>
                    )}
                  </div>
                </>
              )}
              {template.action === "troca" && (
                <>
                  <ArrowLeftRight className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span className="font-semibold">Troca de item</span>
                    {template.swap_note && (
                      <span className="block text-xs text-blue-800 mt-0.5">
                        Retirar: {template.swap_note}
                      </span>
                    )}
                    {(suggestedPaymentName || template.payment_note) && (
                      <span className="block text-xs text-blue-800 mt-0.5">
                        {suggestedPaymentName
                          ? `Pagamento opcional (${suggestedPaymentName})`
                          : "Pagamento opcional"}
                        {template.payment_note ? ` — ${template.payment_note}` : ""}
                      </span>
                    )}
                  </div>
                </>
              )}
              {template.action === "entrega_receber" && (
                <>
                  <CreditCard className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span className="font-semibold">
                      Cobrar na entrega
                      {suggestedPaymentName ? ` — Sugestão: ${suggestedPaymentName}` : ""}
                    </span>
                    {template.payment_note && (
                      <span className="block text-xs text-slate-700 mt-0.5">
                        {template.payment_note}
                      </span>
                    )}
                  </div>
                </>
              )}
              {template.action === "recolher_itens" && (
                <>
                  <Package className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span className="font-semibold">Itens a coletar</span>
                    {template.collected_items && (
                      <span className="block text-xs text-blue-800 mt-0.5">
                        {template.collected_items}
                      </span>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Atalhos rápidos (Mapa + Telefone) */}
        <div className="flex flex-wrap gap-2 mb-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowNavDialog(true)}
            className="h-10 px-3 text-xs font-semibold gap-1.5 flex-1 min-w-[120px]"
          >
            <Navigation className="w-4 h-4 text-primary" />
            Abrir no Mapa
          </Button>

          {cleanPhone.length >= 8 && (
            <a
              href={`tel:${cleanPhone}`}
              className="inline-flex items-center justify-center h-10 px-3 rounded-md border border-input bg-background hover:bg-accent text-xs font-semibold gap-1.5"
            >
              <Phone className="w-4 h-4 text-primary" />
              Ligar
            </a>
          )}
        </div>

        {/* Resumo quando já finalizado */}
        {isFinished && (
          <div className="rounded-xl bg-white border border-gray-200 p-3 space-y-1.5 text-xs text-gray-700">
            {isCompleted && service.completion_details && (
              <>
                <div className="font-semibold text-green-700">
                  Concluído em{" "}
                  {formatDateTime(
                    service.completion_details.completedAt || service.completed_at
                  )}
                </div>
                {service.completion_details.responsibleName && (
                  <div>
                    <span className="text-gray-500">Responsável: </span>
                    <span className="font-medium">
                      {service.completion_details.responsibleName}
                    </span>
                  </div>
                )}
                {service.completion_details.paymentMethod && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-gray-500">Pagamento: </span>
                    <span className="font-medium">
                      {service.completion_details.paymentMethod}
                    </span>
                    {service.completion_details.paymentChanged && (
                      <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 border-amber-200 text-[10px] px-1.5 py-0">
                        Alterado
                        {service.completion_details.expectedPaymentMethod
                          ? ` (era ${service.completion_details.expectedPaymentMethod})`
                          : ""}
                      </Badge>
                    )}
                  </div>
                )}
                {service.completion_details.swapCompleted === false && (
                  <div className="text-amber-800 font-medium">
                    Atenção: item da troca não retirado no local
                  </div>
                )}
                {service.completion_details.collectedItems && (
                  <div className="flex items-center gap-1">
                    <Package className="w-3.5 h-3.5 text-gray-400" />
                    <span>{service.completion_details.collectedItems}</span>
                  </div>
                )}
                {service.completion_details.observations && (
                  <div className="text-gray-600">
                    Obs: {service.completion_details.observations}
                  </div>
                )}
              </>
            )}

            {isCancelled && service.failure_details && (
              <>
                <div className="font-semibold text-red-700">
                  Registrado em {formatDateTime(service.failure_details.completedAt)}
                </div>
                <div>
                  <span className="text-gray-500">Motivo: </span>
                  <span className="font-medium">{service.failure_details.reason}</span>
                </div>
                {service.failure_details.observations && (
                  <div className="text-gray-600">
                    Obs: {service.failure_details.observations}
                  </div>
                )}
              </>
            )}

            {proofPhotoUrl && (
              <a
                href={proofPhotoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-blue-600 font-semibold pt-1 hover:underline"
              >
                <Camera className="w-4 h-4" />
                Ver foto do comprovante
              </a>
            )}
          </div>
        )}

        {/* Ações operacionais para paradas pendentes (qualquer ordem) */}
        {!isFinished && (
          <div className="space-y-2 pt-1">
            {!isInTransit && (
              <Button
                type="button"
                variant="secondary"
                className="w-full h-10 text-xs font-semibold gap-1.5"
                onClick={handleStartStop}
                disabled={isStarting}
              >
                {isStarting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Truck className="w-4 h-4" />
                )}
                Marcar que estou a caminho
              </Button>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <Button
                type="button"
                onClick={() => setShowCompleteModal(true)}
                className="h-12 text-sm font-bold bg-green-600 hover:bg-green-700 text-white gap-1.5"
              >
                <Check className="w-5 h-5" />
                {isCollection
                  ? "Coletado"
                  : template?.action === "troca"
                  ? "Confirmar troca"
                  : "Entregue"}
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => setShowFailureModal(true)}
                className="h-12 text-sm font-bold border-red-300 text-red-700 hover:bg-red-50 gap-1.5"
              >
                <X className="w-5 h-5" />
                {isCollection ? "Não coletado" : "Não entregue"}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Modal escolha Waze / Google Maps */}
      <AlertDialog open={showNavDialog} onOpenChange={setShowNavDialog}>
        <AlertDialogContent className="bg-white max-w-sm rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Abrir navegação</AlertDialogTitle>
            <AlertDialogDescription>
              Escolha o aplicativo para ir até {service.customer_name}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col gap-2 sm:flex-col">
            <Button className="w-full h-12 text-base" onClick={() => openNavigation("waze")}>
              Waze
            </Button>
            <Button
              variant="secondary"
              className="w-full h-12 text-base"
              onClick={() => openNavigation("google")}
            >
              Google Maps
            </Button>
            <AlertDialogCancel className="w-full h-11 mt-1">Cancelar</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Modal concluir entrega / coleta */}
      <Dialog open={showCompleteModal} onOpenChange={setShowCompleteModal}>
        <DialogContent className="bg-white max-w-md w-[95vw] rounded-2xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-left">
              {isCollection ? "Confirmar Coleta" : "Confirmar Entrega"} #{service.service_id}
            </DialogTitle>
          </DialogHeader>
          {isCollection ? (
            <DriverCollectionForm
              token={token}
              service={service}
              onSuccess={() => {
                setShowCompleteModal(false);
                onUpdated();
              }}
              onCancel={() => setShowCompleteModal(false)}
            />
          ) : (
            <DriverDeliveryForm
              token={token}
              service={service}
              paymentMethods={paymentMethods}
              onSuccess={() => {
                setShowCompleteModal(false);
                onUpdated();
              }}
              onCancel={() => setShowCompleteModal(false)}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Modal não entregue */}
      <Dialog open={showFailureModal} onOpenChange={setShowFailureModal}>
        <DialogContent className="bg-white max-w-md w-[95vw] rounded-2xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-left">
              Registrar Ocorrência #{service.service_id}
            </DialogTitle>
          </DialogHeader>
          <DriverFailureForm
            token={token}
            service={service}
            failureReasons={failureReasons}
            onSuccess={() => {
              setShowFailureModal(false);
              onUpdated();
            }}
            onCancel={() => setShowFailureModal(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
};
