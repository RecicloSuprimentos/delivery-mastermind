import { format, isValid } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Activity,
  AlertTriangle,
  Camera,
  Check,
  Clock,
  KeyRound,
  MapPin,
  Navigation,
  Route as RouteIcon,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { RouteProgressSummary } from "@/types/driver";
import type { MonitoredRoute, MonitoredStop } from "@/types/monitoring";
import { getEffectiveMonitoringProgress } from "@/utils/agentDataUtils";
import { getProgressBarSegments } from "@/utils/routeProgress";

interface AgentsListProps {
  routes: MonitoredRoute[];
  progressMap?: Record<string, RouteProgressSummary>;
  selectedRouteId: string | null;
  selectedStopId: string | null;
  onSelectRoute: (routeId: string) => void;
  onSelectStop: (routeId: string, stop: MonitoredStop) => void;
  onOpenMonitor: (route: MonitoredRoute) => void;
  emptyTitle?: string;
  emptyDescription?: string;
}

function getRouteStatusMeta(status: string, failedCount: number) {
  if (status === "completed" && failedCount > 0) {
    return {
      label: "Encerrada c/ ocorrência",
      badgeClass: "bg-vibe-stuck text-white",
      icon: AlertTriangle,
    };
  }
  switch (status) {
    case "in-progress":
      return {
        label: "Em andamento",
        badgeClass: "bg-vibe-working text-white",
        icon: Navigation,
      };
    case "accepted":
      return {
        label: "Aceita",
        badgeClass: "bg-vibe-purple text-white",
        icon: Check,
      };
    case "completed":
      return {
        label: "Finalizada",
        badgeClass: "bg-vibe-done text-white",
        icon: Check,
      };
    default:
      return {
        label: "Aguardando saída",
        badgeClass: "bg-vibe-blue text-white",
        icon: Clock,
      };
  }
}

function formatDateTimeShort(val?: string | null): string | null {
  if (!val) return null;
  const parsed = new Date(val);
  return isValid(parsed) ? format(parsed, "dd/MM HH:mm", { locale: ptBR }) : null;
}

function formatStartHour(val?: string | null): string | null {
  if (!val) return null;
  const parsed = new Date(val);
  return isValid(parsed) ? format(parsed, "HH:mm", { locale: ptBR }) : null;
}

function getStopCircleClasses(stop: MonitoredStop, isStopSelected: boolean) {
  const ringClass = isStopSelected ? "ring-2 ring-gray-900 ring-offset-1" : "";
  switch (stop.status) {
    case "completed":
      return `bg-vibe-done/15 text-emerald-800 border-vibe-done/50 ${ringClass}`;
    case "cancelled":
      return `bg-vibe-stuck/15 text-rose-800 border-vibe-stuck/50 ${ringClass}`;
    case "current":
      return `bg-vibe-working/20 text-amber-900 border-vibe-working ring-2 ring-vibe-working/30 ${
        isStopSelected ? "ring-gray-900" : ""
      }`;
    default:
      return `bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200/70 ${ringClass}`;
  }
}

export function AgentsList({
  routes,
  progressMap,
  selectedRouteId,
  selectedStopId,
  onSelectRoute,
  onSelectStop,
  onOpenMonitor,
  emptyTitle = "Nenhuma rota para exibir",
  emptyDescription = "Não há rotas neste filtro para a data selecionada.",
}: AgentsListProps) {
  if (routes.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200/80 p-10 text-center shadow-sm">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-vibe-bg text-gray-500">
          <RouteIcon className="h-5 w-5" />
        </div>
        <h3 className="text-sm font-semibold text-gray-900">{emptyTitle}</h3>
        <p className="mt-1 text-xs text-gray-500 max-w-md mx-auto">
          {emptyDescription}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {routes.map((route) => {
        const isSelected = route.id === selectedRouteId;
        const effectiveProgress = getEffectiveMonitoringProgress(route, progressMap);
        const { completedPct, failedPct } = effectiveProgress
          ? getProgressBarSegments(effectiveProgress)
          : { completedPct: 0, failedPct: 0 };

        const completedCount = effectiveProgress?.completed ?? 0;
        const failedCount = effectiveProgress?.failed ?? 0;
        const pendingCount = effectiveProgress?.pending ?? route.stops.length;
        const totalCount = effectiveProgress?.total ?? route.stops.length;
        const proofsCount = effectiveProgress?.proofs_count ?? 0;

        const statusMeta = getRouteStatusMeta(route.status, failedCount);
        const StatusIcon = statusMeta.icon;
        const startHour = formatStartHour(route.startTime);
        const lastUpdate = formatDateTimeShort(effectiveProgress?.last_updated_at);

        return (
          <article
            key={route.id}
            onClick={() => onSelectRoute(route.id)}
            className={`group cursor-pointer rounded-2xl bg-white p-4 transition-all duration-150 border ${
              isSelected
                ? "border-vibe-blue ring-2 ring-vibe-blue/20 shadow-md"
                : "border-gray-200/80 shadow-sm hover:border-gray-300 hover:shadow"
            }`}
          >
            {/* Cabeçalho da Rota */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide ${statusMeta.badgeClass}`}
                  >
                    <StatusIcon className="w-3 h-3" />
                    {statusMeta.label}
                  </span>

                  <h3 className="text-sm font-semibold text-gray-900 truncate">
                    {route.name}
                  </h3>

                  {startHour && (
                    <span className="text-[11px] font-medium text-gray-500 tabular-nums">
                      Saída {startHour}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
                  <span className="inline-flex items-center gap-1 font-medium text-gray-800">
                    <MapPin className="w-3.5 h-3.5 text-gray-400" />
                    {route.agentDisplay}
                  </span>

                  {effectiveProgress?.active_token?.access_code && (
                    <span
                      className="inline-flex items-center gap-1 bg-vibe-blue/10 text-vibe-blue px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold"
                      title="Código de acesso do entregador"
                    >
                      <KeyRound className="w-3 h-3" />
                      {effectiveProgress.active_token.access_code}
                    </span>
                  )}

                  {lastUpdate && (
                    <span className="inline-flex items-center gap-1 text-gray-500 text-[11px]">
                      <Clock className="w-3 h-3" />
                      Atualizado {lastUpdate}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenMonitor(route);
                  }}
                  className="h-8 text-xs font-medium gap-1.5 rounded-xl border-gray-200 hover:bg-gray-50"
                >
                  <Activity className="w-3.5 h-3.5 text-vibe-blue" />
                  Acompanhar
                </Button>
              </div>
            </div>

            {/* Barra de Progresso Segmentada */}
            <div className="mt-3.5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-gray-800 tabular-nums">
                  Concluídos: {completedCount} de {totalCount} ({completedPct}%)
                </span>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-medium">
                  <span className="text-amber-700 tabular-nums">
                    Pendentes: {pendingCount}
                  </span>
                  <span className="text-emerald-700 tabular-nums">
                    Realizadas: {completedCount}
                  </span>
                  {failedCount > 0 && (
                    <span className="text-rose-700 font-semibold tabular-nums">
                      Ocorrências: {failedCount}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-blue-700 tabular-nums">
                    <Camera className="w-3 h-3" />
                    {proofsCount}
                  </span>
                </div>
              </div>

              <Progress
                value={completedPct}
                secondaryValue={failedPct}
                indicatorClassName="bg-vibe-done"
                secondaryIndicatorClassName="bg-vibe-stuck"
                className="h-2 bg-gray-200/80"
              />
            </div>

            {/* Linha do Tempo Interativa das Paradas */}
            {route.stops.length > 0 && (
              <div className="mt-3.5 pt-3 border-t border-gray-100">
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {route.stops.map((stop) => {
                    const isStopSelected =
                      isSelected && selectedStopId === stop.id;
                    const tooltipText = [
                      `#${stop.serviceNumber} ${stop.type.toUpperCase()} ${stop.serviceCode ? `#${stop.serviceCode}` : ""}`,
                      stop.customerName,
                      stop.address,
                      stop.actualTime
                        ? `Horário real: ${stop.actualTime}`
                        : stop.estimatedTime
                        ? `Previsto: ${stop.estimatedTime}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" • ");

                    return (
                      <button
                        key={stop.id}
                        type="button"
                        title={tooltipText}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectStop(route.id, stop);
                        }}
                        className="flex flex-col items-center min-w-[52px] max-w-[64px] shrink-0 text-center focus:outline-none"
                      >
                        <div
                          className={`relative w-8 h-8 rounded-full border flex items-center justify-center text-xs font-semibold transition-transform hover:scale-105 ${getStopCircleClasses(
                            stop,
                            isStopSelected
                          )}`}
                        >
                          {stop.status === "completed" ? (
                            <Check className="w-4 h-4" />
                          ) : stop.status === "cancelled" ? (
                            <X className="w-4 h-4" />
                          ) : (
                            stop.serviceNumber
                          )}

                          {stop.completionOrder && (
                            <span
                              className={`absolute -top-1.5 -right-1.5 rounded-full w-4 h-4 text-[9px] font-bold text-white flex items-center justify-center shadow-sm ${
                                stop.status === "cancelled"
                                  ? "bg-vibe-stuck"
                                  : "bg-vibe-done"
                              }`}
                            >
                              {stop.completionOrder}
                            </span>
                          )}
                        </div>

                        <span className="mt-1 text-[10px] font-medium text-gray-700 truncate w-full">
                          {stop.customerName.split(" ")[0]}
                        </span>
                        <span className="text-[10px] text-gray-400 tabular-nums">
                          {stop.actualTime || stop.estimatedTime || "—"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Métricas Operacionais Compactas */}
            <div className="grid grid-cols-4 gap-3 mt-3 pt-2.5 border-t border-gray-100 text-xs">
              <div>
                <div className="text-gray-400 text-[11px]">Coletas</div>
                <div className="font-semibold text-gray-800 tabular-nums">
                  {route.collectionsDone}/{route.collectionsTotal}
                </div>
              </div>
              <div>
                <div className="text-gray-400 text-[11px]">Entregas</div>
                <div className="font-semibold text-gray-800 tabular-nums">
                  {route.deliveriesDone}/{route.deliveriesTotal}
                </div>
              </div>
              <div>
                <div className="text-gray-400 text-[11px]">Pendentes</div>
                <div className="font-semibold text-gray-800 tabular-nums">
                  {pendingCount}
                </div>
              </div>
              <div>
                <div className="text-gray-400 text-[11px]">No prazo</div>
                <div
                  className={`font-semibold tabular-nums ${
                    route.onTimePerformance === null
                      ? "text-gray-400"
                      : route.onTimePerformance >= 80
                      ? "text-emerald-600"
                      : "text-amber-600"
                  }`}
                >
                  {route.onTimePerformance !== null
                    ? `${route.onTimePerformance}%`
                    : "—"}
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
