import {
  Camera,
  Check,
  Clock,
  History,
  Loader2,
  Package,
  RefreshCw,
  Truck,
  User,
  X,
} from "lucide-react";
import { format, isValid } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useAdminRouteDetails } from "@/hooks/useRoutesProgress";
import { formatAgentDisplay } from "@/utils/agentDisplay";
import { getProgressBarSegments } from "@/utils/routeProgress";

interface RouteMonitorModalProps {
  routeId: string | null;
  routeName: string;
  isOpen: boolean;
  onClose: () => void;
}

const ACTION_LABELS: Record<string, string> = {
  token_created: "Link/código de acesso gerado",
  token_accessed: "Entregador acessou a rota",
  token_revoked: "Acesso revogado",
  stop_started: "Deslocamento iniciado para parada",
  delivery_completed: "Entrega concluída",
  collection_completed: "Coleta concluída",
  service_failed: "Registrada não entrega / ocorrência",
};

function fmtDate(val?: string | null) {
  if (!val) return "-";
  const d = new Date(val);
  return isValid(d) ? format(d, "dd/MM HH:mm:ss", { locale: ptBR }) : "-";
}

export const RouteMonitorModal = ({
  routeId,
  routeName,
  isOpen,
  onClose,
}: RouteMonitorModalProps) => {
  const { data, isLoading, refetch, isFetching } = useAdminRouteDetails(routeId, isOpen);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="bg-white max-w-3xl w-[95vw] max-h-[90dvh] overflow-y-auto rounded-xl">
        <DialogHeader>
          <div className="flex items-center justify-between pr-6">
            <DialogTitle className="text-lg">
              Acompanhamento — {routeName}
            </DialogTitle>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="h-8 gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Atualizar
            </Button>
          </div>
        </DialogHeader>

        {isLoading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-gray-500">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <span>Carregando dados em tempo real...</span>
          </div>
        ) : data ? (
          <div className="space-y-5">
            {/* Resumo numérico */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="bg-gray-50 rounded-lg p-3 border">
                <div className="text-xs text-gray-500">Total</div>
                <div className="text-xl font-bold text-gray-900">{data.progress.total}</div>
              </div>
              <div className="bg-amber-50 rounded-lg p-3 border border-amber-100">
                <div className="text-xs text-amber-700">Pendentes</div>
                <div className="text-xl font-bold text-amber-800">{data.progress.pending}</div>
              </div>
              <div className="bg-green-50 rounded-lg p-3 border border-green-100">
                <div className="text-xs text-green-700">Realizadas</div>
                <div className="text-xl font-bold text-green-800">{data.progress.completed}</div>
              </div>
              <div className="bg-red-50 rounded-lg p-3 border border-red-100">
                <div className="text-xs text-red-700">Não realizadas</div>
                <div className="text-xl font-bold text-red-800">{data.progress.failed}</div>
              </div>
              <div className="bg-blue-50 rounded-lg p-3 border border-blue-100 col-span-2 sm:col-span-1">
                <div className="text-xs text-blue-700">Comprovantes</div>
                <div className="text-xl font-bold text-blue-800">{data.progress.proofs_count}</div>
              </div>
            </div>

            {(() => {
              const { completedPct, failedPct } = getProgressBarSegments(data.progress);
              return (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-gray-600">
                    <span>
                      Concluídos: {data.progress.completed} de {data.progress.total} ({completedPct}%)
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Última atualização: {fmtDate(data.progress.last_updated_at)}
                    </span>
                  </div>
                  <Progress
                    value={completedPct}
                    secondaryValue={failedPct}
                    indicatorClassName="bg-vibe-done"
                    className="h-2.5 bg-gray-200"
                  />
                </div>
              );
            })()}

            {data.route && (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 border rounded-lg px-3 py-2 text-xs text-gray-700">
                <span className="inline-flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-gray-500" />
                  <span>Agente: </span>
                  <strong>
                    {formatAgentDisplay(data.route.agent?.name, data.route.agent_alias)}
                  </strong>
                </span>
                {data.active_token && (
                  <>
                    <span>
                      Código ativo: <strong className="font-mono text-primary">{data.active_token.access_code}</strong>
                    </span>
                    <span>
                      Último acesso: <strong>{fmtDate(data.active_token.last_accessed_at)}</strong>
                    </span>
                    <span>Expira: {fmtDate(data.active_token.expires_at)}</span>
                  </>
                )}
              </div>
            )}

            {/* Lista de serviços e comprovantes */}
            <div className="space-y-2.5">
              <h4 className="text-sm font-semibold text-gray-800">
                Serviços da Rota & Comprovantes
              </h4>
              <div className="space-y-2">
                {data.stops.map((stop) => {
                  const s = stop.service;
                  const isDone = s.status === "completed";
                  const isFail = s.status === "cancelled";
                  const isTransit = s.status === "in-transit";
                  const photoUrl =
                    s.completion_details?.podPhotoUrl ||
                    s.failure_details?.podPhotoUrl ||
                    null;

                  return (
                    <div
                      key={stop.id}
                      className="border rounded-lg p-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3 bg-white"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold bg-gray-100 px-2 py-0.5 rounded">
                            #{stop.sequence_number}
                          </span>
                          <span className="text-xs font-semibold uppercase text-gray-600">
                            {s.type} #{s.service_id}
                          </span>
                          {isDone && (
                            <Badge className="bg-green-100 text-green-800 hover:bg-green-100 gap-1">
                              <Check className="w-3 h-3" /> Concluído
                            </Badge>
                          )}
                          {isFail && (
                            <Badge className="bg-red-100 text-red-800 hover:bg-red-100 gap-1">
                              <X className="w-3 h-3" /> Não realizado
                            </Badge>
                          )}
                          {isTransit && (
                            <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100 gap-1">
                              <Truck className="w-3 h-3" /> Em deslocamento
                            </Badge>
                          )}
                          {!isDone && !isFail && !isTransit && (
                            <Badge variant="outline" className="text-amber-700 border-amber-300">
                              Pendente
                            </Badge>
                          )}
                        </div>

                        <div className="font-medium text-sm text-gray-900">{s.customer_name}</div>
                        <div className="text-xs text-gray-500">{s.address}</div>

                        {isDone && s.completion_details && (
                          <div className="text-xs text-gray-700 bg-green-50/70 rounded p-2 mt-1 space-y-0.5">
                            <div>
                              <strong>Concluído em:</strong>{" "}
                              {fmtDate(s.completion_details.completedAt || s.completed_at)}
                            </div>
                            {s.completion_details.responsibleName && (
                              <div>
                                <strong>Recebedor/Resp.:</strong>{" "}
                                {s.completion_details.responsibleName}
                              </div>
                            )}
                            {s.completion_details.paymentMethod && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span>
                                  <strong>Pagamento:</strong> {s.completion_details.paymentMethod}
                                </span>
                                {s.completion_details.paymentChanged && (
                                  <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100 border border-amber-300 text-[10px] px-1.5 py-0">
                                    Alterado
                                    {s.completion_details.expectedPaymentMethod
                                      ? ` (previsto: ${s.completion_details.expectedPaymentMethod})`
                                      : ""}
                                  </Badge>
                                )}
                              </div>
                            )}
                            {s.completion_details.swapCompleted === false && (
                              <div className="text-amber-800 font-semibold">
                                ⚠ Item da troca não retirado no local
                              </div>
                            )}
                            {s.completion_details.collectedItems && (
                              <div className="flex items-center gap-1">
                                <Package className="w-3 h-3" />
                                <span>{s.completion_details.collectedItems}</span>
                              </div>
                            )}
                            {s.completion_details.observations && (
                              <div>
                                <strong>Obs:</strong> {s.completion_details.observations}
                              </div>
                            )}
                          </div>
                        )}

                        {isFail && s.failure_details && (
                          <div className="text-xs text-red-800 bg-red-50/70 rounded p-2 mt-1 space-y-0.5">
                            <div>
                              <strong>Registrado em:</strong>{" "}
                              {fmtDate(s.failure_details.completedAt)}
                            </div>
                            <div>
                              <strong>Motivo:</strong> {s.failure_details.reason}
                            </div>
                            {s.failure_details.observations && (
                              <div>
                                <strong>Obs:</strong> {s.failure_details.observations}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {photoUrl && (
                        <a
                          href={photoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 group flex flex-col items-center gap-1"
                        >
                          <img
                            src={photoUrl}
                            alt="Comprovante"
                            className="w-20 h-20 object-cover rounded-lg border border-gray-200 group-hover:opacity-90"
                          />
                          <span className="text-[11px] text-blue-600 inline-flex items-center gap-1 group-hover:underline">
                            <Camera className="w-3 h-3" />
                            Ampliar
                          </span>
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Histórico de eventos */}
            {data.activity_logs.length > 0 && (
              <div className="space-y-2 pt-2 border-t">
                <h4 className="text-sm font-semibold text-gray-800 flex items-center gap-1.5">
                  <History className="w-4 h-4 text-gray-500" />
                  Histórico de Alterações
                </h4>
                <div className="max-h-44 overflow-y-auto space-y-1.5 text-xs">
                  {data.activity_logs.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-2 bg-gray-50 px-3 py-1.5 rounded border border-gray-100"
                    >
                      <span className="text-gray-800">
                        {ACTION_LABELS[log.action] || log.action}
                        {log.details?.service_code ? ` (#${log.details.service_code})` : ""}
                        {log.details?.responsible_name ? ` — ${log.details.responsible_name}` : ""}
                        {log.details?.payment_changed
                          ? ` [Pagamento alterado: ${log.details.expected_payment || "-"} → ${log.details.payment_method || "-"}]`
                          : ""}
                        {log.details?.swap_completed === false ? " [Troca: item não retirado]" : ""}
                        {log.details?.reason ? ` — ${log.details.reason}` : ""}
                      </span>
                      <span className="text-gray-500 shrink-0">{fmtDate(log.created_at)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
};
