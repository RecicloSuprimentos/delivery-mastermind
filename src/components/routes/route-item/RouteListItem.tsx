import { useState } from "react";
import { Activity, Camera, Clock, KeyRound } from "lucide-react";
import { format, isValid } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Route } from "@/types/routes";
import type { RouteProgressSummary } from "@/types/driver";
import type { RouteDistanceStat } from "@/hooks/useRoutesProgress";
import { RouteActions } from "./RouteActions";
import { RouteStats } from "./RouteStats";
import { formatDateTime } from "./utils";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { RouteMonitorModal } from "@/components/driver/RouteMonitorModal";
import {
  computeLocalRouteProgress,
  getProgressBarSegments,
  selectEffectiveRouteProgress,
} from "@/utils/routeProgress";

interface RouteListItemProps {
  route: Route;
  onPrint: (route: Route) => void;
  statusTranslations: Record<string, string>;
  progress?: RouteProgressSummary;
  distanceStats?: RouteDistanceStat | null;
  onRefreshProgress?: () => void;
}

export const RouteListItem = ({
  route,
  onPrint,
  progress,
  distanceStats,
  onRefreshProgress,
}: RouteListItemProps) => {
  const [isMonitorOpen, setIsMonitorOpen] = useState(false);

  const localProgress = computeLocalRouteProgress(route);
  const effectiveProgress = selectEffectiveRouteProgress(progress, localProgress);
  const { completedPct, failedPct } = effectiveProgress
    ? getProgressBarSegments(effectiveProgress)
    : { completedPct: 0, failedPct: 0 };

  const formattedLastUpdate = (() => {
    if (!effectiveProgress?.last_updated_at) return null;
    const d = new Date(effectiveProgress.last_updated_at);
    return isValid(d) ? format(d, "dd/MM HH:mm", { locale: ptBR }) : null;
  })();

  return (
    <>
      <div className="bg-white p-4 rounded-lg shadow-sm border-none transition-all hover:shadow-md">
        <div className="flex flex-col space-y-3">
          <div className="flex justify-between items-start gap-2">
            <div>
              <h3 className="text-sm font-semibold">{route.name}</h3>
              <p className="text-xs text-gray-500">
                {formatDateTime(route.start_time)}
              </p>
            </div>
            <RouteActions
              route={route}
              onPrint={onPrint}
              onOpenMonitor={() => setIsMonitorOpen(true)}
              onTokenChanged={onRefreshProgress}
            />
          </div>

          <RouteStats
            route={route}
            distanceStats={distanceStats}
            disableIndividualFetch={true}
          />

          {effectiveProgress && route.status !== "cancelled" && (
            <div className="pt-2 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex-1 space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="font-medium text-gray-700">
                    Concluídos:{" "}
                    <strong>
                      {effectiveProgress.completed} de {effectiveProgress.total} ({completedPct}%)
                    </strong>
                  </span>
                  <span className="text-amber-700 font-medium">
                    Pendentes: {effectiveProgress.pending}
                  </span>
                  <span className="text-green-700 font-medium">
                    Realizadas: {effectiveProgress.completed}
                  </span>
                  <span className="text-red-700 font-medium">
                    Não realizadas: {effectiveProgress.failed}
                  </span>
                  <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
                    <Camera className="w-3.5 h-3.5" />
                    Comprovantes: {effectiveProgress.proofs_count}
                  </span>
                  {formattedLastUpdate && (
                    <span className="inline-flex items-center gap-1 text-gray-500">
                      <Clock className="w-3 h-3" />
                      Atualizado: {formattedLastUpdate}
                    </span>
                  )}
                  {effectiveProgress.active_token?.access_code && (
                    <span className="inline-flex items-center gap-1 bg-primary/10 text-primary px-2 py-0.5 rounded font-mono font-semibold">
                      <KeyRound className="w-3 h-3" />
                      {effectiveProgress.active_token.access_code}
                    </span>
                  )}
                </div>
                <Progress
                  value={completedPct}
                  secondaryValue={failedPct}
                  indicatorClassName="bg-vibe-done"
                  className="h-2 bg-gray-200"
                />
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsMonitorOpen(true)}
                className="h-7 text-xs gap-1.5 shrink-0"
              >
                <Activity className="w-3.5 h-3.5 text-blue-600" />
                Acompanhar
              </Button>
            </div>
          )}
        </div>
      </div>

      <RouteMonitorModal
        routeId={route.id}
        routeName={route.name}
        isOpen={isMonitorOpen}
        onClose={() => setIsMonitorOpen(false)}
      />
    </>
  );
};
