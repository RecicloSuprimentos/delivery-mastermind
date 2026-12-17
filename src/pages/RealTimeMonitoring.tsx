import { useEffect, useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  List,
  Map as MapIcon,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { format, isToday, isYesterday, startOfToday, subDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Navigation } from "@/components/Navigation";
import { AgentsList } from "@/components/monitoring/AgentsList";
import { AgentLocationMap } from "@/components/monitoring/AgentLocationMap";
import { MapControls } from "@/components/monitoring/MapControls";
import { RouteMonitorModal } from "@/components/driver/RouteMonitorModal";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useAgentsData } from "@/hooks/useAgentsData";
import { useRoutesProgress } from "@/hooks/useRoutesProgress";
import { useRealtimeServices } from "@/hooks/useRealtimeServices";
import { cn } from "@/lib/utils";
import type {
  MonitoredRoute,
  MonitoredStop,
  RealtimeRouteTab,
} from "@/types/monitoring";
import {
  filterMonitoredRoutes,
  getEffectiveMonitoringProgress,
} from "@/utils/agentDataUtils";

const TAB_EMPTY_COPY: Record<
  RealtimeRouteTab,
  { title: string; description: string }
> = {
  active: {
    title: "Nenhuma rota ativa no momento",
    description:
      "Todas as rotas de hoje foram concluídas ou ainda não há rotas iniciadas. Consulte 'Concluídas' ou 'Todas' para ver o turno completo.",
  },
  issues: {
    title: "Nenhuma ocorrência registrada",
    description:
      "Nenhuma rota apresenta paradas marcadas como não realizadas na data selecionada.",
  },
  completed: {
    title: "Nenhuma rota concluída sem ocorrências",
    description:
      "As rotas 100% finalizadas aparecerão aqui para conferência de comprovantes.",
  },
  all: {
    title: "Nenhuma rota encontrada",
    description:
      "Não há rotas registradas para a data ou termo de busca selecionado.",
  },
};

const RealTimeMonitoring = () => {
  const [selectedDate, setSelectedDate] = useState<Date>(startOfToday());
  const [activeTab, setActiveTab] = useState<RealtimeRouteTab>("active");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<"list" | "map">("list");
  const [monitorRoute, setMonitorRoute] = useState<{
    id: string;
    name: string;
  } | null>(null);

  // Camadas do mapa (todas funcionais)
  const [showServices, setShowServices] = useState(true);
  const [showBases, setShowBases] = useState(true);
  const [showUnassignedServices, setShowUnassignedServices] = useState(false);
  const [showAgents, setShowAgents] = useState(true);
  const [recenterSignal, setRecenterSignal] = useState(0);

  useRealtimeServices();

  const {
    data: routes,
    isLoading,
    isFetching,
    error,
    refetch,
    operationalBase,
    unassignedServices,
  } = useAgentsData(selectedDate, {
    includeUnassignedServices: showUnassignedServices,
  });

  const routeIds = useMemo(() => routes.map((r) => r.id), [routes]);
  const { data: progressMap, refetch: refetchProgress } =
    useRoutesProgress(routeIds);

  // Ajusta aba padrão ao trocar entre "Hoje" e datas passadas
  const handleSelectDate = (date: Date) => {
    setSelectedDate(date);
    setSelectedRouteId(null);
    setSelectedStopId(null);
    setActiveTab(isToday(date) ? "active" : "all");
  };

  // Contadores operacionais para o KPI strip e abas
  const summaryCounts = useMemo(() => {
    let inProgress = 0;
    let awaitingDeparture = 0;
    let completedClean = 0;
    let withIssues = 0;

    for (const route of routes) {
      const eff = getEffectiveMonitoringProgress(route, progressMap);
      const failedCount =
        eff?.failed ?? route.stops.filter((s) => s.status === "cancelled").length;

      if (failedCount > 0) withIssues++;
      if (route.status === "in-progress") {
        inProgress++;
      } else if (route.status === "completed") {
        if (failedCount === 0) completedClean++;
      } else {
        awaitingDeparture++;
      }
    }

    return {
      active: inProgress + awaitingDeparture,
      inProgress,
      awaitingDeparture,
      issues: withIssues,
      completed: completedClean,
      all: routes.length,
    };
  }, [routes, progressMap]);

  const filteredRoutes = useMemo(
    () => filterMonitoredRoutes(routes, activeTab, progressMap, searchTerm),
    [routes, activeTab, progressMap, searchTerm]
  );

  // Mantém seleção coerente se a rota sair da lista filtrada (ex.: ao concluir)
  useEffect(() => {
    if (
      selectedRouteId &&
      !filteredRoutes.some((route) => route.id === selectedRouteId)
    ) {
      setSelectedRouteId(null);
      setSelectedStopId(null);
    }
  }, [filteredRoutes, selectedRouteId]);

  const hasAgentGps = useMemo(
    () => routes.some((r) => Boolean(r.currentLocation)),
    [routes]
  );

  const handleSelectRoute = (routeId: string) => {
    setSelectedRouteId((prev) => (prev === routeId ? null : routeId));
    setSelectedStopId(null);
  };

  const handleSelectStop = (routeId: string, stop: MonitoredStop) => {
    setSelectedRouteId(routeId);
    setSelectedStopId(stop.id);
    setMobileView("map");
  };

  const handleOpenMonitor = (route: MonitoredRoute) => {
    setMonitorRoute({ id: route.id, name: route.name });
  };

  const handleManualRefresh = () => {
    refetch();
    refetchProgress();
  };

  const getDateLabel = (date: Date) => {
    if (isToday(date)) return "Hoje";
    if (isYesterday(date)) return "Ontem";
    return format(date, "dd/MM/yyyy", { locale: ptBR });
  };

  const emptyCopy = searchTerm.trim()
    ? TAB_EMPTY_COPY.all
    : TAB_EMPTY_COPY[activeTab];

  return (
    <div className="min-h-screen bg-vibe-bg">
      <Navigation />

      <main className="pt-[73px]">
        <div className="flex flex-col lg:flex-row lg:h-[calc(100vh-73px)]">
          {/* Coluna Esquerda: Painel de Rotas */}
          <section
            className={cn(
              "flex-1 overflow-y-auto",
              mobileView === "map" ? "hidden lg:block" : "block"
            )}
          >
            <div className="p-4 space-y-4 max-w-5xl mx-auto">
              {/* Header + Seletor de Data */}
              <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="inline-block h-2.5 w-2.5 rounded-full bg-vibe-done animate-pulse" />
                      <h1 className="text-lg font-bold text-gray-900">
                        Acompanhamento em Tempo Real
                      </h1>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Monitore rotas ativas, paradas por status e ocorrências de campo
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center rounded-xl bg-vibe-bg p-1 border border-gray-200/70">
                      <button
                        type="button"
                        onClick={() => handleSelectDate(startOfToday())}
                        className={cn(
                          "px-3 py-1 rounded-lg text-xs font-semibold transition-colors",
                          isToday(selectedDate)
                            ? "bg-white text-gray-900 shadow-sm"
                            : "text-gray-600 hover:text-gray-900"
                        )}
                      >
                        Hoje
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleSelectDate(subDays(startOfToday(), 1))
                        }
                        className={cn(
                          "px-3 py-1 rounded-lg text-xs font-semibold transition-colors",
                          isYesterday(selectedDate)
                            ? "bg-white text-gray-900 shadow-sm"
                            : "text-gray-600 hover:text-gray-900"
                        )}
                      >
                        Ontem
                      </button>
                      <Popover>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className={cn(
                              "inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors",
                              !isToday(selectedDate) && !isYesterday(selectedDate)
                                ? "bg-white text-gray-900 shadow-sm"
                                : "text-gray-600 hover:text-gray-900"
                            )}
                          >
                            <CalendarIcon className="h-3.5 w-3.5" />
                            {!isToday(selectedDate) && !isYesterday(selectedDate)
                              ? getDateLabel(selectedDate)
                              : "Data"}
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0 bg-white" align="end">
                          <Calendar
                            mode="single"
                            selected={selectedDate}
                            onSelect={(date) => date && handleSelectDate(date)}
                            disabled={(date) => date > new Date()}
                            initialFocus
                            className="bg-white rounded-md border"
                          />
                        </PopoverContent>
                      </Popover>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleManualRefresh}
                      disabled={isFetching}
                      className="h-8 rounded-xl border-gray-200 text-xs gap-1.5"
                      title="Atualizar dados agora"
                    >
                      <RefreshCw
                        className={cn(
                          "h-3.5 w-3.5",
                          isFetching && "animate-spin"
                        )}
                      />
                      Atualizar
                    </Button>
                  </div>
                </div>

                {/* KPI Strip Clicável */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab("active")}
                    className="text-left rounded-xl border border-amber-200/80 bg-amber-50/60 px-3 py-2 hover:bg-amber-50 transition-colors"
                  >
                    <div className="text-[11px] font-medium text-amber-800">
                      Em andamento
                    </div>
                    <div className="text-xl font-bold text-amber-900 tabular-nums">
                      {summaryCounts.inProgress}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("active")}
                    className="text-left rounded-xl border border-blue-200/80 bg-blue-50/60 px-3 py-2 hover:bg-blue-50 transition-colors"
                  >
                    <div className="text-[11px] font-medium text-blue-800">
                      Aguardando saída
                    </div>
                    <div className="text-xl font-bold text-blue-900 tabular-nums">
                      {summaryCounts.awaitingDeparture}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("issues")}
                    className={cn(
                      "text-left rounded-xl border px-3 py-2 transition-colors",
                      summaryCounts.issues > 0
                        ? "border-rose-200 bg-rose-50/80 hover:bg-rose-50"
                        : "border-gray-200 bg-gray-50/60 hover:bg-gray-50"
                    )}
                  >
                    <div
                      className={cn(
                        "text-[11px] font-medium",
                        summaryCounts.issues > 0
                          ? "text-rose-800"
                          : "text-gray-600"
                      )}
                    >
                      Com ocorrência
                    </div>
                    <div
                      className={cn(
                        "text-xl font-bold tabular-nums",
                        summaryCounts.issues > 0
                          ? "text-rose-700"
                          : "text-gray-800"
                      )}
                    >
                      {summaryCounts.issues}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("completed")}
                    className="text-left rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3 py-2 hover:bg-emerald-50 transition-colors"
                  >
                    <div className="text-[11px] font-medium text-emerald-800">
                      Concluídas (100%)
                    </div>
                    <div className="text-xl font-bold text-emerald-700 tabular-nums">
                      {summaryCounts.completed}
                    </div>
                  </button>
                </div>

                {/* Filtros de Aba + Busca */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: "active", label: "Ativas", count: summaryCounts.active },
                        {
                          id: "issues",
                          label: "Ocorrências",
                          count: summaryCounts.issues,
                          alert: summaryCounts.issues > 0,
                        },
                        {
                          id: "completed",
                          label: "Concluídas",
                          count: summaryCounts.completed,
                        },
                        { id: "all", label: "Todas", count: summaryCounts.all },
                      ] as Array<{
                        id: RealtimeRouteTab;
                        label: string;
                        count: number;
                        alert?: boolean;
                      }>
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                          activeTab === tab.id
                            ? tab.alert
                              ? "bg-vibe-stuck text-white shadow-sm"
                              : "bg-gray-900 text-white shadow-sm"
                            : tab.alert
                            ? "bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
                            : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
                        )}
                      >
                        <span>{tab.label}</span>
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-0.2 text-[10px] tabular-nums",
                            activeTab === tab.id
                              ? "bg-white/20 text-white"
                              : "bg-gray-100 text-gray-700"
                          )}
                        >
                          {tab.count}
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="relative sm:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                    <Input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Filtrar rota, entregador ou cliente..."
                      className="h-8 pl-8 pr-7 text-xs rounded-xl bg-vibe-bg border-gray-200"
                    />
                    {searchTerm && (
                      <button
                        type="button"
                        onClick={() => setSearchTerm("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                        aria-label="Limpar filtro"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Aviso de filtro ativo no mapa */}
              {selectedRouteId && (
                <div className="flex items-center justify-between rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2 text-xs text-blue-900">
                  <span>
                    Mapa focado na rota selecionada (
                    <strong>
                      {routes.find((r) => r.id === selectedRouteId)?.name}
                    </strong>
                    ).
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRouteId(null);
                      setSelectedStopId(null);
                    }}
                    className="font-semibold text-blue-700 hover:underline"
                  >
                    Mostrar todas no mapa
                  </button>
                </div>
              )}

              {/* Lista de Rotas */}
              {error ? (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
                  Erro ao carregar rotas em tempo real:{" "}
                  {error instanceof Error ? error.message : "tente novamente."}
                </div>
              ) : isLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((item) => (
                    <div
                      key={item}
                      className="h-36 rounded-2xl bg-white border border-gray-200/80 p-4 animate-pulse space-y-3"
                    >
                      <div className="h-4 w-1/3 bg-gray-200 rounded" />
                      <div className="h-2.5 w-full bg-gray-100 rounded" />
                      <div className="flex gap-2">
                        <div className="h-8 w-8 rounded-full bg-gray-200" />
                        <div className="h-8 w-8 rounded-full bg-gray-200" />
                        <div className="h-8 w-8 rounded-full bg-gray-200" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <AgentsList
                  routes={filteredRoutes}
                  progressMap={progressMap}
                  selectedRouteId={selectedRouteId}
                  selectedStopId={selectedStopId}
                  onSelectRoute={handleSelectRoute}
                  onSelectStop={handleSelectStop}
                  onOpenMonitor={handleOpenMonitor}
                  emptyTitle={emptyCopy.title}
                  emptyDescription={emptyCopy.description}
                />
              )}
            </div>
          </section>

          {/* Coluna Direita: Mapa Operacional */}
          <section
            className={cn(
              "w-full lg:w-[42%] xl:w-[44%] relative border-t lg:border-t-0 lg:border-l border-gray-200/80",
              mobileView === "map"
                ? "h-[calc(100vh-125px)] lg:h-full block"
                : "hidden lg:block lg:h-full"
            )}
          >
            <AgentLocationMap
              routes={filteredRoutes}
              selectedRouteId={selectedRouteId}
              selectedStopId={selectedStopId}
              operationalBase={operationalBase}
              unassignedServices={unassignedServices}
              showAgents={showAgents}
              showBases={showBases}
              showServices={showServices}
              showUnassignedServices={showUnassignedServices}
              recenterSignal={recenterSignal}
              onSelectRoute={(id) => {
                setSelectedRouteId(id);
                setSelectedStopId(null);
              }}
              onOpenMonitor={handleOpenMonitor}
            />
            <MapControls
              showServices={showServices}
              setShowServices={setShowServices}
              showBases={showBases}
              setShowBases={setShowBases}
              showUnassignedServices={showUnassignedServices}
              setShowUnassignedServices={setShowUnassignedServices}
              showAgents={showAgents}
              setShowAgents={setShowAgents}
              hasAgentGps={hasAgentGps}
              onRecenter={() => setRecenterSignal((s) => s + 1)}
            />
          </section>
        </div>

        {/* Alternador flutuante Mobile Lista / Mapa */}
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 lg:hidden">
          <div className="inline-flex items-center rounded-full bg-white/95 backdrop-blur-md p-1 border border-gray-200 shadow-lg">
            <button
              type="button"
              onClick={() => setMobileView("list")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
                mobileView === "list"
                  ? "bg-gray-900 text-white"
                  : "text-gray-600"
              )}
            >
              <List className="h-3.5 w-3.5" />
              Rotas ({filteredRoutes.length})
            </button>
            <button
              type="button"
              onClick={() => setMobileView("map")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
                mobileView === "map"
                  ? "bg-gray-900 text-white"
                  : "text-gray-600"
              )}
            >
              <MapIcon className="h-3.5 w-3.5" />
              Mapa
            </button>
          </div>
        </div>
      </main>

      <RouteMonitorModal
        routeId={monitorRoute?.id || null}
        routeName={monitorRoute?.name || ""}
        isOpen={Boolean(monitorRoute)}
        onClose={() => setMonitorRoute(null)}
      />
    </div>
  );
};

export default RealTimeMonitoring;
