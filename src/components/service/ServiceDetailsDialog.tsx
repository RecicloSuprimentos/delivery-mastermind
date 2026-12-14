
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SendToBack, PackageCheck, MapPin, Phone, Clock, FileEdit, Mail, Camera, CheckCircle2, XCircle, Zap, User } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Service } from "@/types/services";
import type { PaymentMethodOption } from "@/types/driver";
import { formatAgentDisplay } from "@/utils/agentDisplay";
import {
  COMPLETION_ACTIONS,
  getPaymentMethodName,
  getPrepaidMethodMeta,
  parseCompletionTemplate,
} from "@/utils/completionTemplate";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { queryKeys } from "@/lib/queryKeys";

interface ServiceDetailsDialogProps {
  service: Service | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ServiceDetailsDialog = ({ service, isOpen, onClose }: ServiceDetailsDialogProps) => {
  const parsedTemplate = parseCompletionTemplate(service?.completion_template);

  const { data: paymentMethods = [] } = useQuery({
    queryKey: ["paymentMethods"],
    enabled: isOpen && !!parsedTemplate?.payment_method_id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payment_methods")
        .select("id, name");
      if (error) return [] as PaymentMethodOption[];
      return (data || []) as PaymentMethodOption[];
    },
  });

  const { data: routeAgentInfo } = useQuery({
    queryKey: queryKeys.services.routeAgent(service?.id),
    enabled: isOpen && !!service?.id && service.status !== "not-assigned",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("route_stops")
        .select("routes(agent_alias, agent:system_users(name))")
        .eq("service_id", service!.id)
        .limit(1)
        .maybeSingle();

      if (error || !data) return null;
      const routeObj = data.routes as unknown as {
        agent_alias?: string | null;
        agent?: { name?: string | null } | null;
      } | null;
      if (!routeObj?.agent?.name) return null;
      return formatAgentDisplay(routeObj.agent.name, routeObj.agent_alias);
    },
  });

  if (!service) return null;

  const agentDisplay =
    routeAgentInfo ||
    (service.assigned_to?.name ? service.assigned_to.name : null);

  const templateMeta = parsedTemplate ? COMPLETION_ACTIONS[parsedTemplate.action] : null;
  const suggestedPaymentName = getPaymentMethodName(
    parsedTemplate?.payment_method_id,
    paymentMethods,
    parsedTemplate?.action
  );
  const prepaidMeta = getPrepaidMethodMeta(parsedTemplate?.prepaid_method);
  const prepaidDisplay =
    prepaidMeta?.summaryText || parsedTemplate?.payment_note || null;

  const isCollection = service.type === "coleta";
  const bgColor = isCollection ? "bg-[#F2FCE2]" : "bg-[#D3E4FD]";
  const Icon = isCollection ? SendToBack : PackageCheck;

  const formatDate = (date: string | undefined) => {
    if (!date) return "";
    try {
      const parsed = new Date(date);
      if (isNaN(parsed.getTime())) return date.replace("T", " ").replace(/\..+Z?$/, "").replace("Z", "");
      return format(parsed, "dd/MM/yyyy HH:mm", { locale: ptBR });
    } catch {
      return date;
    }
  };

  const completionDetails = service.completion_details as {
    completedAt?: string;
    podPhotoUrl?: string;
    observations?: string;
    responsibleName?: string;
    paymentMethod?: string;
    collectedItems?: string;
    paymentChanged?: boolean;
    expectedPaymentMethod?: string;
    isPaymentException?: boolean;
    swapCompleted?: boolean;
  } | undefined;

  const failureDetails = service.failure_details as {
    reason?: string;
    observations?: string;
    completedAt?: string;
    podPhotoUrl?: string;
  } | undefined;

  const isDeliveryFailure = service.status === "cancelled" && Boolean(failureDetails);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className={`${bgColor} border-0`}>
        <DialogHeader>
          <div className="flex items-center justify-between gap-3 pr-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-white rounded-full">
                <Icon className="h-6 w-6" />
              </div>
              <DialogTitle className="text-lg">
                {service.type.toUpperCase()} #{service.service_id}
              </DialogTitle>
            </div>
            {isDeliveryFailure && (
              <span className="inline-flex items-center gap-1 rounded-full bg-vibe-stuck px-2.5 py-1 text-xs font-semibold text-white shrink-0">
                <XCircle className="h-3.5 w-3.5" />
                Não realizado
              </span>
            )}
          </div>
        </DialogHeader>

        <div className="space-y-4 mt-4">
          <div className="bg-white rounded-lg p-4 space-y-3">
            <h3 className="font-medium text-base">{service.customer_name}</h3>
            
            <div className="flex items-center gap-2 text-gray-600">
              <MapPin className="h-4 w-4 shrink-0" />
              <span className="text-sm">{service.address}</span>
            </div>

            <div className="flex items-center gap-2 text-gray-600">
              <Phone className="h-4 w-4 shrink-0" />
              <span className="text-sm">{service.phone}</span>
            </div>

            {service.email && (
              <div className="flex items-center gap-2 text-gray-600">
                <Mail className="h-4 w-4 shrink-0" />
                <span className="text-sm">{service.email}</span>
              </div>
            )}

            {service.time_window && (
              <div className="flex items-center gap-2 text-gray-600">
                <Clock className="h-4 w-4 shrink-0" />
                <span className="text-sm">{service.time_window}</span>
              </div>
            )}

            {agentDisplay && (
              <div className="flex items-center gap-2 text-gray-600">
                <User className="h-4 w-4 shrink-0" />
                <span className="text-sm">Agente: {agentDisplay}</span>
              </div>
            )}

            {service.observations && (
              <div className="flex items-start gap-2 text-gray-600">
                <FileEdit className="h-4 w-4 mt-1 shrink-0" />
                <span className="text-sm whitespace-pre-wrap">{service.observations}</span>
              </div>
            )}

            {parsedTemplate && templateMeta && (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5 space-y-1 text-xs text-slate-700">
                <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                  <Zap className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  <span>Ação pré-configurada: {templateMeta.shortLabel}</span>
                </div>
                {parsedTemplate.swap_note && (
                  <div>
                    <span className="text-slate-500">Retirar na troca: </span>
                    <span className="font-medium">{parsedTemplate.swap_note}</span>
                  </div>
                )}
                {suggestedPaymentName && (
                  <div>
                    <span className="text-slate-500">Pagamento sugerido: </span>
                    <span className="font-medium">{suggestedPaymentName}</span>
                  </div>
                )}
                {prepaidDisplay && (
                  <div>
                    <span className="text-slate-500">Detalhe pagamento: </span>
                    <span className="font-medium">{prepaidDisplay}</span>
                  </div>
                )}
                {parsedTemplate.collected_items && (
                  <div>
                    <span className="text-slate-500">Itens a coletar: </span>
                    <span className="font-medium">{parsedTemplate.collected_items}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="bg-white/50 rounded-lg p-4 space-y-2">
            <div className="text-sm">
              <span className="text-gray-500">Criado em: </span>
              {formatDate(service.created_at)}
            </div>
            {service.updated_at && service.updated_at !== service.created_at && (
              <div className="text-sm">
                <span className="text-gray-500">Atualizado em: </span>
                {formatDate(service.updated_at)}
              </div>
            )}
            {service.completed_at && (
              <div className="text-sm">
                <span className="text-gray-500">Finalizado em: </span>
                {formatDate(service.completed_at)}
              </div>
            )}
          </div>

          {/* Comprovante de entrega / coleta */}
          {service.status === 'completed' && completionDetails && (
            <div className="bg-white rounded-lg p-4 space-y-3">
              <div className="flex items-center gap-2 text-green-700 font-medium">
                <CheckCircle2 className="h-4 w-4" />
                <span className="text-sm">
                  {isCollection ? "Coleta Confirmada" : "Entrega Confirmada"}
                </span>
              </div>

              {completionDetails.completedAt && (
                <div className="text-sm text-gray-600">
                  <span className="text-gray-500">Horário: </span>
                  {formatDate(completionDetails.completedAt)}
                </div>
              )}

              {completionDetails.responsibleName && (
                <div className="text-sm text-gray-600">
                  <span className="text-gray-500">Responsável: </span>
                  {completionDetails.responsibleName}
                </div>
              )}

              {completionDetails.paymentMethod && (
                <div className="text-sm text-gray-600 flex flex-wrap items-center gap-2">
                  <span>
                    <span className="text-gray-500">Pagamento: </span>
                    {completionDetails.paymentMethod}
                  </span>
                  {completionDetails.paymentChanged && (
                    <span className="inline-flex items-center rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">
                      Alterado
                      {completionDetails.expectedPaymentMethod
                        ? ` (previsto: ${completionDetails.expectedPaymentMethod})`
                        : ""}
                    </span>
                  )}
                </div>
              )}

              {completionDetails.swapCompleted === false && (
                <div className="rounded bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-xs font-medium text-amber-900">
                  Troca parcial: item usado não retirado no local
                </div>
              )}

              {completionDetails.collectedItems && (
                <div className="text-sm text-gray-600">
                  <span className="text-gray-500">Itens coletados: </span>
                  {completionDetails.collectedItems}
                </div>
              )}

              {completionDetails.observations && (
                <div className="flex items-start gap-2 text-gray-600">
                  <FileEdit className="h-4 w-4 mt-0.5 shrink-0" />
                  <span className="text-sm">{completionDetails.observations}</span>
                </div>
              )}

              {completionDetails.podPhotoUrl && (
                <a
                  href={completionDetails.podPhotoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-col gap-2 text-sm text-blue-600 hover:text-blue-800 hover:underline"
                >
                  <img
                    src={completionDetails.podPhotoUrl}
                    alt="Comprovante"
                    className="w-36 h-24 object-cover rounded-md border border-gray-200"
                  />
                  <span className="inline-flex items-center gap-1.5">
                    <Camera className="h-4 w-4" />
                    Ver foto comprovante
                  </span>
                </a>
              )}
            </div>
          )}

          {/* Ocorrência / não realizado */}
          {service.status === 'cancelled' && failureDetails && (
            <div className="bg-white rounded-lg p-4 space-y-3">
              <div className="flex items-center gap-2 text-red-700 font-medium">
                <XCircle className="h-4 w-4" />
                <span className="text-sm">Serviço Não Realizado</span>
              </div>
              {failureDetails.completedAt && (
                <div className="text-sm text-gray-600">
                  <span className="text-gray-500">Horário: </span>
                  {formatDate(failureDetails.completedAt)}
                </div>
              )}
              {failureDetails.reason && (
                <div className="text-sm text-gray-600">
                  <span className="text-gray-500">Motivo: </span>
                  {failureDetails.reason}
                </div>
              )}
              {failureDetails.observations && (
                <div className="text-sm text-gray-600">
                  <span className="text-gray-500">Obs: </span>
                  {failureDetails.observations}
                </div>
              )}
              {failureDetails.podPhotoUrl && (
                <a
                  href={failureDetails.podPhotoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:underline"
                >
                  <Camera className="h-4 w-4" />
                  Ver foto da ocorrência
                </a>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
