import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { RouteStopItem } from "./stops/RouteStopItem";
import { AvailableServiceItem } from "./stops/AvailableServiceItem";
import { RouteStopsHeader } from "./stops/RouteStopsHeader";
import { useRouteStops } from "./stops/useRouteStops";
import type { Service } from "@/types/routes";

interface RouteStopsListProps {
  services: Service[];
  selectedStops: Service[];
  onStopsChange: (stops: Service[]) => void;
  onOptimize?: () => void;
  onInvertRoute?: () => void;
  disabled?: boolean;
  selectedStartService?: string;
  selectedEndService?: string;
  isLoadingServices?: boolean;
}

export const RouteStopsList = ({ 
  services,
  selectedStops,
  onStopsChange,
  onOptimize,
  onInvertRoute,
  disabled,
  selectedStartService,
  selectedEndService,
  isLoadingServices = false,
}: RouteStopsListProps) => {
  const {
    handleAddStop,
    handleAddAllStops,
    handleRemoveStop,
    handleInvertStops,
    getAvailableServices,
  } = useRouteStops({
    services,
    selectedStops,
    onStopsChange,
    disabled,
    selectedStartService,
    selectedEndService,
  });

  const handleDragEnd = (result: any) => {
    if (!result.destination || disabled) return;

    const items = Array.from(selectedStops);
    const [reorderedItem] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, reorderedItem);

    onStopsChange(items);
  };

  const handleInvertAndRecalculate = () => {
    handleInvertStops();
    // Chama a função específica para recalcular a rota invertida
    if (onInvertRoute) {
      setTimeout(onInvertRoute, 0);
    }
  };

  const availableServices = getAvailableServices();
  
  const startServiceObj = selectedStartService ? services.find(s => s.id === selectedStartService) : null;
  const endServiceObj = selectedEndService ? services.find(s => s.id === selectedEndService) : null;
  const isEndSameAsStart = startServiceObj && endServiceObj && startServiceObj.id === endServiceObj.id;
  
  const totalSelected = selectedStops.length + (startServiceObj ? 1 : 0) + (endServiceObj && !isEndSameAsStart ? 1 : 0);

  return (
    <div className="space-y-4">
      <RouteStopsHeader
        onOptimize={onOptimize || (() => {})}
        onInvert={handleInvertAndRecalculate}
        onAddAll={handleAddAllStops}
        disabled={disabled}
        hasAvailableServices={availableServices.length > 0}
      />

      <div className="space-y-2">
        {startServiceObj && (
          <RouteStopItem
            stop={startServiceObj}
            isFixedStart={true}
            disabled={true}
          />
        )}
        
        <DragDropContext onDragEnd={handleDragEnd}>
          <Droppable droppableId="stops">
            {(provided) => (
              <div
                {...provided.droppableProps}
                ref={provided.innerRef}
                className="space-y-2"
              >
                {selectedStops.map((stop, index) => (
                  <Draggable 
                    key={stop.id} 
                    draggableId={stop.id} 
                    index={index}
                    isDragDisabled={disabled}
                  >
                    {(provided) => (
                      <RouteStopItem
                        stop={stop}
                        index={index}
                        onRemove={handleRemoveStop}
                        disabled={disabled}
                        provided={provided}
                      />
                    )}
                  </Draggable>
                ))}
                {provided.placeholder}
              </div>
            )}
          </Droppable>
        </DragDropContext>
        
        {endServiceObj && !isEndSameAsStart && (
          <RouteStopItem
            stop={endServiceObj}
            isFixedEnd={true}
            disabled={true}
          />
        )}
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium text-gray-500">Serviços Disponíveis</h3>
        {isLoadingServices ? (
          <div className="p-4 text-sm text-gray-500 bg-gray-50 rounded-lg border border-gray-200">
            Sincronizando serviços disponíveis...
          </div>
        ) : availableServices.length === 0 ? (
          <div className="p-4 text-sm text-gray-400 bg-gray-50 rounded-lg border border-dashed border-gray-200">
            Nenhum serviço disponível no momento.
          </div>
        ) : (
          availableServices.map(service => (
            <AvailableServiceItem
              key={service.id}
              service={service}
              onAdd={handleAddStop}
              disabled={disabled}
            />
          ))
        )}
      </div>

      <div className="flex items-center justify-between text-sm text-gray-500 border-t pt-4">
        <div>
          <div>Paradas selecionadas: {totalSelected}</div>
          <div>Serviços disponíveis: {availableServices.length}</div>
        </div>
      </div>
    </div>
  );
};