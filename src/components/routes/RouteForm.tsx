import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { RouteFormHeader } from "./RouteFormHeader";
import { RouteFormContent } from "./RouteFormContent";
import { useRouteFormState } from "@/hooks/useRouteFormState";
import { useRouteData } from "./form/useRouteData";
import {
  buildEmptyRouteFormSnapshot,
  buildRouteFormSnapshotFromRoute,
  filterAndSortRouteStops,
  hasRemoteRouteConflict,
  isRouteFormDirty,
  reconcileStopsWithFreshData,
  type RouteFormInitialData,
  type RouteFormSnapshot,
} from "@/utils/routeFormSync";
import type { Database } from "@/integrations/supabase/types";
import type { Service } from "@/types/routes";

type RouteInsert = Database["public"]["Tables"]["routes"]["Insert"];

export interface RouteSaveMeta {
  expectedUpdatedAt?: string | null;
}

interface RouteFormProps {
  onSave: (
    routeData: RouteInsert,
    selectedStops: Service[],
    meta?: RouteSaveMeta
  ) => Promise<void>;
  isLoading: boolean;
  routeId?: string;
  initialData?: RouteFormInitialData | null;
  isViewMode?: boolean;
  onRefreshRoute?: () => Promise<unknown> | void;
  isRefreshingRoute?: boolean;
}

export const RouteForm = ({
  onSave,
  isLoading,
  routeId,
  initialData,
  isViewMode,
  onRefreshRoute,
  isRefreshingRoute = false,
}: RouteFormProps) => {
  const { toast } = useToast();

  const {
    date,
    setDate,
    startLocationType,
    setStartLocationType,
    endLocationType,
    setEndLocationType,
    selectedStartService,
    setSelectedStartService,
    selectedEndService,
    setSelectedEndService,
    routeName,
    setRouteName,
    selectedAgent,
    setSelectedAgent,
    agentAlias,
    setAgentAlias,
    selectedStops,
    setSelectedStops,
    routeStats,
    handleRouteStats,
    handleOptimizedStops,
    handleOptimize,
    validateForm,
  } = useRouteFormState();

  const {
    agents,
    services,
    settings,
    isServicesFetching,
    isServicesFetchedAfterMount,
  } = useRouteData(routeId);

  const [baselineSnapshot, setBaselineSnapshot] = useState<RouteFormSnapshot | null>(null);
  const [baselineUpdatedAt, setBaselineUpdatedAt] = useState<string | null>(null);
  const [dismissedConflictVersion, setDismissedConflictVersion] = useState<string | null>(null);

  const currentSnapshot = useMemo<RouteFormSnapshot>(
    () => ({
      name: routeName,
      agentId: selectedAgent ?? "",
      agentAlias,
      startTimeIso: date && !Number.isNaN(date.getTime()) ? date.toISOString() : "",
      startLocationType,
      selectedStartService: startLocationType === "service" ? selectedStartService ?? "" : "",
      endLocationType,
      selectedEndService: endLocationType === "service" ? selectedEndService ?? "" : "",
      stopIds: selectedStops.map((s) => s.id),
    }),
    [
      routeName,
      selectedAgent,
      agentAlias,
      date,
      startLocationType,
      selectedStartService,
      endLocationType,
      selectedEndService,
      selectedStops,
    ]
  );

  const currentSnapshotRef = useRef(currentSnapshot);
  currentSnapshotRef.current = currentSnapshot;

  const selectedStopsRef = useRef(selectedStops);
  selectedStopsRef.current = selectedStops;

  const servicesRef = useRef(services);
  servicesRef.current = services;

  const baselineSnapshotRef = useRef(baselineSnapshot);
  baselineSnapshotRef.current = baselineSnapshot;

  const baselineUpdatedAtRef = useRef(baselineUpdatedAt);
  baselineUpdatedAtRef.current = baselineUpdatedAt;

  const effectiveBaseline = baselineSnapshot ?? buildEmptyRouteFormSnapshot();
  const isDirty = isViewMode ? false : isRouteFormDirty(currentSnapshot, effectiveBaseline);

  const hasConflict =
    !!routeId &&
    !isViewMode &&
    isDirty &&
    !!initialData &&
    hasRemoteRouteConflict(baselineUpdatedAt, initialData.updated_at) &&
    dismissedConflictVersion !== (initialData.updated_at ?? "unknown");

  const applyInitialData = useCallback(
    (data: RouteFormInitialData) => {
      const nextSnapshot = buildRouteFormSnapshotFromRoute(data);
      const sortedStops = filterAndSortRouteStops(data.route_stops);

      setRouteName(nextSnapshot.name);
      setSelectedAgent(nextSnapshot.agentId || undefined);
      setAgentAlias(nextSnapshot.agentAlias);
      setDate(nextSnapshot.startTimeIso ? new Date(nextSnapshot.startTimeIso) : undefined);
      setStartLocationType(nextSnapshot.startLocationType);
      setSelectedStartService(
        nextSnapshot.startLocationType === "service"
          ? nextSnapshot.selectedStartService || undefined
          : undefined
      );
      setEndLocationType(nextSnapshot.endLocationType);
      setSelectedEndService(
        nextSnapshot.endLocationType === "service"
          ? nextSnapshot.selectedEndService || undefined
          : undefined
      );
      setSelectedStops(sortedStops);

      baselineSnapshotRef.current = nextSnapshot;
      baselineUpdatedAtRef.current = data.updated_at ?? null;
      setBaselineSnapshot(nextSnapshot);
      setBaselineUpdatedAt(data.updated_at ?? null);
      setDismissedConflictVersion(null);
    },
    [
      setAgentAlias,
      setDate,
      setEndLocationType,
      setRouteName,
      setSelectedAgent,
      setSelectedEndService,
      setSelectedStartService,
      setSelectedStops,
      setStartLocationType,
    ]
  );

  // Hidratação inicial + ressincronização segura quando chegar atualização do servidor
  useEffect(() => {
    if (!initialData) return;

    if (!baselineSnapshotRef.current) {
      applyInitialData(initialData);
      return;
    }

    const dirtyNow = isViewMode
      ? false
      : isRouteFormDirty(currentSnapshotRef.current, baselineSnapshotRef.current);

    if (!dirtyNow) {
      applyInitialData(initialData);
      return;
    }

    // Se o usuário já está editando, preserva o rascunho mas atualiza status/cancelamentos das paradas
    const remoteStops = filterAndSortRouteStops(initialData.route_stops);
    const reconciled = reconcileStopsWithFreshData(
      selectedStopsRef.current,
      servicesRef.current || [],
      remoteStops,
      { dropMissingFromPool: false }
    );

    if (reconciled.changed) {
      setSelectedStops(reconciled.stops);
    }
  }, [initialData, isViewMode, applyInitialData, setSelectedStops]);

  // Em criação (/routes/new) ou quando a pool de serviços atualizar em tempo real,
  // remove automaticamente do rascunho serviços cancelados ou alocados em outra rota
  useEffect(() => {
    if (!services || !isServicesFetchedAfterMount) return;

    const remoteStops = initialData ? filterAndSortRouteStops(initialData.route_stops) : [];
    const reconciled = reconcileStopsWithFreshData(
      selectedStopsRef.current,
      services,
      remoteStops,
      { dropMissingFromPool: !routeId }
    );

    if (reconciled.changed) {
      setSelectedStops(reconciled.stops);
      if (reconciled.droppedCount > 0) {
        toast({
          title: "Lista de paradas atualizada",
          description:
            reconciled.droppedCount === 1
              ? "1 serviço foi removido do rascunho por ter sido cancelado ou alocado em outra rota."
              : `${reconciled.droppedCount} serviços foram removidos do rascunho por terem sido cancelados ou alocados em outra rota.`,
        });
      }
    }

    if (!routeId) {
      const availableIds = new Set(services.map((s) => s.id));
      if (
        startLocationType === "service" &&
        selectedStartService &&
        !availableIds.has(selectedStartService)
      ) {
        setSelectedStartService(undefined as unknown as string);
        setStartLocationType("operational_base");
      }
      if (
        endLocationType === "service" &&
        selectedEndService &&
        !availableIds.has(selectedEndService)
      ) {
        setSelectedEndService(undefined as unknown as string);
        setEndLocationType("operational_base");
      }
    }
  }, [
    services,
    isServicesFetchedAfterMount,
    routeId,
    initialData,
    startLocationType,
    selectedStartService,
    endLocationType,
    selectedEndService,
    setSelectedStops,
    setSelectedStartService,
    setStartLocationType,
    setSelectedEndService,
    setEndLocationType,
    toast,
  ]);

  const handleReloadLatest = async () => {
    if (onRefreshRoute) {
      const result = await onRefreshRoute();
      const latest = (result as { data?: RouteFormInitialData | null } | undefined)?.data;
      if (latest) {
        applyInitialData(latest);
        return;
      }
    }
    if (initialData) {
      applyInitialData(initialData);
    }
  };

  const handleAgentChange = (nextAgentId: string) => {
    if (nextAgentId !== selectedAgent) {
      setAgentAlias("");
    }
    setSelectedAgent(nextAgentId);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) return;

    const cleanAlias = agentAlias.trim() || null;
    const routeData: RouteInsert = {
      name: routeName,
      agent_id: selectedAgent!,
      agent_alias: cleanAlias,
      start_time: date!.toISOString(),
      start_location_type: startLocationType,
      start_location_reference:
        startLocationType === "operational_base" ? settings?.id : selectedStartService!,
      end_location_type: endLocationType,
      end_location_reference:
        endLocationType === "operational_base" ? settings?.id : selectedEndService!,
      total_distance: routeStats?.distance,
      total_duration: routeStats?.duration,
      status: initialData?.status || "assigned",
    };

    await onSave(routeData, selectedStops, {
      expectedUpdatedAt: baselineUpdatedAt,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <RouteFormHeader
        onSave={handleSubmit}
        isLoading={isLoading}
        routeId={routeId}
        isViewMode={isViewMode}
        isDirty={isDirty}
      />

      {hasConflict && (
        <div className="pt-20">
          <Alert className="border-amber-300 bg-amber-50 text-amber-950">
            <AlertTriangle className="h-4 w-4 text-amber-700" />
            <AlertTitle>Rota atualizada externamente</AlertTitle>
            <AlertDescription className="mt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span>
                Outro operador ou entregador alterou esta rota enquanto você editava. Recarregue os dados atuais para evitar conflito ao salvar.
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleReloadLatest}
                  disabled={isRefreshingRoute}
                  className="gap-1.5"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingRoute ? "animate-spin" : ""}`} />
                  Recarregar dados atuais
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setDismissedConflictVersion(initialData?.updated_at ?? "unknown")
                  }
                >
                  Fechar aviso
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        </div>
      )}

      <RouteFormContent
        routeName={routeName}
        setRouteName={setRouteName}
        selectedAgent={selectedAgent}
        setSelectedAgent={handleAgentChange}
        agentAlias={agentAlias}
        setAgentAlias={setAgentAlias}
        date={date}
        setDate={setDate}
        startLocationType={startLocationType}
        setStartLocationType={setStartLocationType}
        endLocationType={endLocationType}
        setEndLocationType={setEndLocationType}
        selectedStartService={selectedStartService}
        setSelectedStartService={setSelectedStartService}
        selectedEndService={selectedEndService}
        setSelectedEndService={setSelectedEndService}
        selectedStops={selectedStops}
        setSelectedStops={setSelectedStops}
        onOptimize={handleOptimize}
        onRouteStats={handleRouteStats}
        onOptimizedStops={handleOptimizedStops}
        agents={agents}
        services={services}
        settings={settings}
        isViewMode={isViewMode}
        routeStatus={initialData?.status}
        isLoadingServices={isServicesFetching && !isServicesFetchedAfterMount}
      />
    </form>
  );
};
