import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GoogleMap, InfoWindow, Marker, Polyline } from "@react-google-maps/api";
import type {
  MonitoredRoute,
  MonitoredStop,
  OperationalBasePoint,
  UnassignedMapService,
} from "@/types/monitoring";

interface AgentLocationMapProps {
  routes: MonitoredRoute[];
  selectedRouteId: string | null;
  selectedStopId: string | null;
  operationalBase: OperationalBasePoint | null;
  unassignedServices: UnassignedMapService[];
  showAgents: boolean;
  showBases: boolean;
  showServices: boolean;
  showUnassignedServices: boolean;
  recenterSignal: number;
  onSelectRoute: (routeId: string) => void;
  onOpenMonitor: (route: MonitoredRoute) => void;
}

type ActiveInfoWindow =
  | {
      kind: "stop";
      route: MonitoredRoute;
      stop: MonitoredStop;
      position: { lat: number; lng: number };
    }
  | {
      kind: "base";
      address: string;
      position: { lat: number; lng: number };
    }
  | {
      kind: "unassigned";
      service: UnassignedMapService;
      position: { lat: number; lng: number };
    }
  | {
      kind: "agent";
      route: MonitoredRoute;
      position: { lat: number; lng: number };
    };

const FALLBACK_CENTER = {
  lat: -19.9167,
  lng: -43.9345,
};

function getStopMarkerColor(status: MonitoredStop["status"]) {
  switch (status) {
    case "completed":
      return { fill: "#00C875", stroke: "#047857", label: "Concluído" };
    case "cancelled":
      return { fill: "#E2445C", stroke: "#9F1239", label: "Ocorrência" };
    case "current":
      return { fill: "#FDAB3D", stroke: "#B45309", label: "Em deslocamento" };
    default:
      return { fill: "#579BFC", stroke: "#1D4ED8", label: "Pendente" };
  }
}

export function AgentLocationMap({
  routes,
  selectedRouteId,
  selectedStopId,
  operationalBase,
  unassignedServices,
  showAgents,
  showBases,
  showServices,
  showUnassignedServices,
  recenterSignal,
  onSelectRoute,
  onOpenMonitor,
}: AgentLocationMapProps) {
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [info, setInfo] = useState<ActiveInfoWindow | null>(null);
  const lastCameraTriggerRef = useRef<string>("");

  const selectedRoute = useMemo(
    () => routes.find((r) => r.id === selectedRouteId) || null,
    [routes, selectedRouteId]
  );

  const routesForPins = useMemo(
    () => (selectedRoute ? [selectedRoute] : routes),
    [selectedRoute, routes]
  );

  const visibleStops = useMemo(() => {
    if (!showServices) return [];
    const list: Array<{
      route: MonitoredRoute;
      stop: MonitoredStop;
      lat: number;
      lng: number;
    }> = [];

    for (const route of routesForPins) {
      for (const stop of route.stops) {
        if (typeof stop.latitude === "number" && typeof stop.longitude === "number") {
          list.push({
            route,
            stop,
            lat: stop.latitude,
            lng: stop.longitude,
          });
        }
      }
    }
    return list;
  }, [routesForPins, showServices]);

  const polylinePath = useMemo(() => {
    if (!selectedRoute || !showServices) return [];
    const path: google.maps.LatLngLiteral[] = [];
    if (showBases && operationalBase) {
      path.push({
        lat: operationalBase.latitude,
        lng: operationalBase.longitude,
      });
    }
    for (const stop of selectedRoute.stops) {
      if (typeof stop.latitude === "number" && typeof stop.longitude === "number") {
        path.push({ lat: stop.latitude, lng: stop.longitude });
      }
    }
    return path;
  }, [selectedRoute, showServices, showBases, operationalBase]);

  // Abre InfoWindow automaticamente ao clicar em uma parada da timeline
  useEffect(() => {
    if (!selectedRoute || !selectedStopId) return;
    const stop = selectedRoute.stops.find((s) => s.id === selectedStopId);
    if (
      stop &&
      typeof stop.latitude === "number" &&
      typeof stop.longitude === "number"
    ) {
      const pos = { lat: stop.latitude, lng: stop.longitude };
      setInfo({ kind: "stop", route: selectedRoute, stop, position: pos });
      if (map) {
        map.panTo(pos);
      }
    }
  }, [selectedRoute, selectedStopId, map]);

  const fitVisibleBounds = useCallback(() => {
    if (!map) return;
    const bounds = new google.maps.LatLngBounds();
    let pointsCount = 0;

    for (const item of visibleStops) {
      bounds.extend({ lat: item.lat, lng: item.lng });
      pointsCount++;
    }

    if (showAgents) {
      for (const route of routesForPins) {
        if (route.currentLocation) {
          bounds.extend({
            lat: route.currentLocation.latitude,
            lng: route.currentLocation.longitude,
          });
          pointsCount++;
        }
      }
    }

    if (showUnassignedServices) {
      for (const svc of unassignedServices) {
        bounds.extend({ lat: svc.latitude, lng: svc.longitude });
        pointsCount++;
      }
    }

    if (showBases && operationalBase) {
      bounds.extend({
        lat: operationalBase.latitude,
        lng: operationalBase.longitude,
      });
      pointsCount++;
    }

    if (pointsCount === 0 || bounds.isEmpty()) {
      map.setCenter(
        operationalBase
          ? { lat: operationalBase.latitude, lng: operationalBase.longitude }
          : FALLBACK_CENTER
      );
      map.setZoom(12);
      return;
    }

    if (pointsCount === 1) {
      map.setCenter(bounds.getCenter());
      map.setZoom(14);
      return;
    }

    map.fitBounds(bounds, 48);
  }, [
    map,
    visibleStops,
    showAgents,
    routesForPins,
    showUnassignedServices,
    unassignedServices,
    showBases,
    operationalBase,
  ]);

  // Ajusta câmera somente na seleção de rota, carga inicial com pontos ou clique em "Centralizar"
  useEffect(() => {
    if (!map) return;
    const hasAnyPoint =
      visibleStops.length > 0 ||
      (showBases && Boolean(operationalBase)) ||
      (showUnassignedServices && unassignedServices.length > 0);
    const triggerKey = `${selectedRouteId || "all"}|${recenterSignal}|${hasAnyPoint}`;
    if (lastCameraTriggerRef.current === triggerKey) return;
    lastCameraTriggerRef.current = triggerKey;
    fitVisibleBounds();
  }, [
    map,
    selectedRouteId,
    recenterSignal,
    visibleStops.length,
    showBases,
    operationalBase,
    showUnassignedServices,
    unassignedServices.length,
    fitVisibleBounds,
  ]);

  const initialCenter = operationalBase
    ? { lat: operationalBase.latitude, lng: operationalBase.longitude }
    : FALLBACK_CENTER;

  return (
    <GoogleMap
      mapContainerClassName="w-full h-full"
      center={initialCenter}
      zoom={12}
      onLoad={setMap}
      options={{
        streetViewControl: false,
        mapTypeControl: false,
        fullscreenControl: false,
        clickableIcons: false,
        gestureHandling: "cooperative",
        zoomControl: true,
        zoomControlOptions: {
          position: google.maps.ControlPosition.RIGHT_TOP,
        },
        styles: [
          {
            featureType: "poi",
            elementType: "labels",
            stylers: [{ visibility: "off" }],
          },
        ],
        maxZoom: 18,
        minZoom: 5,
      }}
    >
      {/* Traçado sequencial quando há uma rota selecionada */}
      {polylinePath.length > 1 && (
        <Polyline
          path={polylinePath}
          options={{
            strokeColor: "#579BFC",
            strokeOpacity: 0.75,
            strokeWeight: 3,
            geodesic: true,
          }}
        />
      )}

      {/* Base Operacional */}
      {showBases && operationalBase && (
        <Marker
          position={{
            lat: operationalBase.latitude,
            lng: operationalBase.longitude,
          }}
          zIndex={50}
          onClick={() =>
            setInfo({
              kind: "base",
              address: operationalBase.address || "Base Operacional",
              position: {
                lat: operationalBase.latitude,
                lng: operationalBase.longitude,
              },
            })
          }
          icon={{
            path: google.maps.SymbolPath.CIRCLE,
            scale: 11,
            fillColor: "#0EA5E9",
            fillOpacity: 1,
            strokeColor: "#0369A1",
            strokeWeight: 2,
          }}
          label={{
            text: "B",
            color: "#FFFFFF",
            fontWeight: "bold",
            fontSize: "11px",
          }}
        />
      )}

      {/* Paradas das Rotas coloridas por status Vibe */}
      {visibleStops.map(({ route, stop, lat, lng }) => {
        const colors = getStopMarkerColor(stop.status);
        const isCurrent = stop.status === "current";
        return (
          <Marker
            key={`${route.id}-${stop.id}`}
            position={{ lat, lng }}
            zIndex={isCurrent ? 120 : selectedRouteId === route.id ? 90 : 70}
            onClick={() => {
              onSelectRoute(route.id);
              setInfo({
                kind: "stop",
                route,
                stop,
                position: { lat, lng },
              });
            }}
            icon={{
              path: google.maps.SymbolPath.CIRCLE,
              scale: isCurrent ? 13 : 11,
              fillColor: colors.fill,
              fillOpacity: 1,
              strokeColor: colors.stroke,
              strokeWeight: 2,
            }}
            label={{
              text: String(stop.serviceNumber),
              color: "#FFFFFF",
              fontWeight: "bold",
              fontSize: "11px",
            }}
          />
        );
      })}

      {/* Serviços ainda não atribuídos */}
      {showUnassignedServices &&
        unassignedServices.map((svc) => (
          <Marker
            key={`unassigned-${svc.id}`}
            position={{ lat: svc.latitude, lng: svc.longitude }}
            zIndex={40}
            onClick={() =>
              setInfo({
                kind: "unassigned",
                service: svc,
                position: { lat: svc.latitude, lng: svc.longitude },
              })
            }
            icon={{
              path: google.maps.SymbolPath.CIRCLE,
              scale: 8,
              fillColor: "#C4C4C4",
              fillOpacity: 0.95,
              strokeColor: "#6B7280",
              strokeWeight: 1.5,
            }}
          />
        ))}

      {/* GPS de Agentes (quando houver dados em agent_locations) */}
      {showAgents &&
        routesForPins.map((route) => {
          if (!route.currentLocation) return null;
          const pos = {
            lat: route.currentLocation.latitude,
            lng: route.currentLocation.longitude,
          };
          return (
            <Marker
              key={`gps-${route.id}`}
              position={pos}
              zIndex={150}
              onClick={() =>
                setInfo({ kind: "agent", route, position: pos })
              }
              icon={{
                path: "M12 0C7.58 0 4 3.58 4 8c0 5.25 8 13 8 13s8-7.75 8-13c0-4.42-3.58-8-8-8zm0 11c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3z",
                fillColor: "#2563EB",
                fillOpacity: 1,
                strokeWeight: 1.5,
                strokeColor: "#FFFFFF",
                scale: 1.4,
              }}
            />
          );
        })}

      {/* InfoWindow contextual */}
      {info && (
        <InfoWindow
          position={info.position}
          onCloseClick={() => setInfo(null)}
        >
          <div className="p-1 max-w-[240px] space-y-1 text-xs">
            {info.kind === "stop" && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-gray-900">
                    #{info.stop.serviceNumber} • {info.stop.type.toUpperCase()}{" "}
                    {info.stop.serviceCode ? `#${info.stop.serviceCode}` : ""}
                  </span>
                  <span
                    className="px-1.5 py-0.5 rounded text-[10px] font-semibold text-white"
                    style={{
                      backgroundColor: getStopMarkerColor(info.stop.status).fill,
                    }}
                  >
                    {getStopMarkerColor(info.stop.status).label}
                  </span>
                </div>
                <div className="font-medium text-gray-900">
                  {info.stop.customerName}
                </div>
                <div className="text-gray-600">{info.stop.address}</div>
                <div className="text-gray-500 pt-0.5">
                  Rota: <strong>{info.route.name}</strong> ({info.route.agentDisplay})
                </div>
                <button
                  type="button"
                  onClick={() => onOpenMonitor(info.route)}
                  className="mt-1 inline-flex items-center text-[11px] font-semibold text-blue-600 hover:underline"
                >
                  Abrir acompanhamento e comprovantes →
                </button>
              </>
            )}

            {info.kind === "base" && (
              <>
                <div className="font-semibold text-sky-700">Base Operacional</div>
                <div className="text-gray-700">{info.address}</div>
              </>
            )}

            {info.kind === "unassigned" && (
              <>
                <div className="font-semibold text-gray-800">
                  Sem rota • {info.service.type.toUpperCase()} #{info.service.serviceCode}
                </div>
                <div className="font-medium text-gray-900">
                  {info.service.customerName}
                </div>
                <div className="text-gray-600">{info.service.address}</div>
                {info.service.timeWindow && (
                  <div className="text-gray-500">Janela: {info.service.timeWindow}</div>
                )}
              </>
            )}

            {info.kind === "agent" && (
              <>
                <div className="font-semibold text-gray-900">
                  {info.route.agentDisplay}
                </div>
                <div className="text-gray-600">Rota: {info.route.name}</div>
              </>
            )}
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
  );
}
