import type { Service } from "@/types/routes";
import { useToast } from "@/components/ui/use-toast";

interface UseRouteStopsProps {
  services: Service[];
  selectedStops: Service[];
  onStopsChange: (stops: Service[]) => void;
  disabled?: boolean;
  selectedStartService?: string;
  selectedEndService?: string;
}

export const useRouteStops = ({
  services,
  selectedStops,
  onStopsChange,
  disabled,
  selectedStartService,
  selectedEndService,
}: UseRouteStopsProps) => {
  const { toast } = useToast();

  const getAvailableServices = () => {
    return services.filter(
      (service) =>
        service.status !== "cancelled" &&
        !selectedStops.find((s) => s.id === service.id) &&
        service.id !== selectedStartService &&
        service.id !== selectedEndService
    );
  };

  const handleAddStop = (service: Service) => {
    if (!selectedStops.find((s) => s.id === service.id) && !disabled) {
      onStopsChange([...selectedStops, service]);
    }
  };

  const handleAddAllStops = () => {
    if (disabled) return;

    const availableServices = getAvailableServices();
    onStopsChange([...selectedStops, ...availableServices]);
  };

  /**
   * Mantém a remoção de parada como rascunho local consistente com
   * adicionar/reordenar/inverter. A gravação real acontece atomicamente ao clicar em Salvar.
   */
  const handleRemoveStop = (serviceId: string) => {
    if (disabled) return;

    const targetStop = selectedStops.find((s) => s.id === serviceId);
    if (!targetStop) return;

    if (targetStop.status === "in-transit" || targetStop.status === "completed") {
      toast({
        title: "Operação não permitida",
        description: "Não é possível remover uma parada que já está em trânsito ou concluída.",
        variant: "destructive",
      });
      return;
    }

    onStopsChange(selectedStops.filter((s) => s.id !== serviceId));
  };

  const handleInvertStops = () => {
    if (!disabled && selectedStops.length > 1) {
      const completedStops = selectedStops.filter((stop) => stop.status === "completed");
      const pendingStops = selectedStops.filter((stop) => stop.status !== "completed");

      const invertedPendingStops = [...pendingStops].reverse();
      onStopsChange([...completedStops, ...invertedPendingStops]);
    }
  };

  return {
    handleAddStop,
    handleAddAllStops,
    handleRemoveStop,
    handleInvertStops,
    getAvailableServices,
  };
};
