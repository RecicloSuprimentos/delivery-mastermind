import { Clock, MapPin, Phone, RefreshCw, Route as RouteIcon, User } from "lucide-react";
import { format, isValid } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import type { DriverRoutePayload } from "@/types/driver";
import { getProgressBarSegments } from "@/utils/routeProgress";

export type DriverStopFilter = "all" | "pending" | "done";

interface DriverRouteHeaderProps {
  data: DriverRoutePayload;
  filter: DriverStopFilter;
  onFilterChange: (filter: DriverStopFilter) => void;
  onRefresh: () => void;
  isRefreshing?: boolean;
}

export const DriverRouteHeader = ({
  data,
  filter,
  onFilterChange,
  onRefresh,
  isRefreshing,
}: DriverRouteHeaderProps) => {
  const { route, progress, expires_at, company } = data;

  const formattedStart = (() => {
    const d = new Date(route.start_time);
    return isValid(d) ? format(d, "dd/MM 'às' HH:mm", { locale: ptBR }) : "-";
  })();

  const formattedExpires = (() => {
    const d = new Date(expires_at);
    return isValid(d) ? format(d, "dd/MM 'às' HH:mm", { locale: ptBR }) : "-";
  })();

  const distanceKm = route.total_distance
    ? `${(route.total_distance / 1000).toFixed(1)} km`
    : null;

  const durationStr = route.total_duration
    ? (() => {
        const mins = Math.round(route.total_duration / 60);
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return h > 0 ? `${h}h${m}min` : `${m}min`;
      })()
    : null;

  const doneCount = progress.completed + progress.failed;
  const { completedPct, failedPct } = getProgressBarSegments(progress);

  return (
    <header className="bg-white border-b shadow-sm sticky top-0 z-20">
      <div className="max-w-xl mx-auto px-4 pt-4 pb-3 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              {company.name}
            </p>
            <h1 className="text-xl font-bold text-gray-900 truncate">
              Rota {route.name}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600 mt-1">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-gray-400" />
                {formattedStart}
              </span>
              {distanceKm && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-gray-400" />
                  {distanceKm}
                </span>
              )}
              {durationStr && (
                <span className="inline-flex items-center gap-1">
                  <RouteIcon className="w-3.5 h-3.5 text-gray-400" />
                  ~{durationStr}
                </span>
              )}
              {route.agent_name && (
                <span className="inline-flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-gray-400" />
                  {route.agent_name}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {company.phone && (
              <a
                href={`tel:${company.phone.replace(/\D/g, "")}`}
                className="inline-flex items-center justify-center h-9 w-9 rounded-full border border-gray-200 text-gray-700 hover:bg-gray-50"
                title={`Ligar para ${company.name}`}
              >
                <Phone className="w-4 h-4" />
              </a>
            )}
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="h-9 w-9 rounded-full"
              title="Atualizar lista"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>

        {/* Barra de Progresso */}
        <div className="bg-gray-50 rounded-xl p-3 border border-gray-100 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-gray-800">
              Concluídas: {progress.completed} de {progress.total} paradas ({completedPct}%)
            </span>
            <span className="text-gray-500">Expira {formattedExpires}</span>
          </div>
          <Progress
            value={completedPct}
            secondaryValue={failedPct}
            indicatorClassName="bg-vibe-done"
            className="h-2.5 bg-gray-200"
          />
          <div className="flex items-center justify-between text-[11px] font-medium pt-0.5">
            <span className="text-amber-700">Pendentes: {progress.pending}</span>
            <span className="text-green-700">Concluídas: {progress.completed}</span>
            <span className="text-red-700">Não entregues: {progress.failed}</span>
          </div>
        </div>

        {/* Filtros rápidos */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onFilterChange("pending")}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
              filter === "pending"
                ? "bg-primary text-white shadow-sm"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200"
            }`}
          >
            Pendentes ({progress.pending})
          </button>
          <button
            type="button"
            onClick={() => onFilterChange("done")}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
              filter === "done"
                ? "bg-primary text-white shadow-sm"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200"
            }`}
          >
            Finalizadas ({doneCount})
          </button>
          <button
            type="button"
            onClick={() => onFilterChange("all")}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
              filter === "all"
                ? "bg-primary text-white shadow-sm"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200"
            }`}
          >
            Todas ({progress.total})
          </button>
        </div>
      </div>
    </header>
  );
};
