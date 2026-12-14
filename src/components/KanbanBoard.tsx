import { memo, useMemo, useState } from "react";
import {
  format,
  isThisMonth,
  isThisWeek,
  isToday,
  isWithinInterval,
  isYesterday,
} from "date-fns";
import { OptimizedKanbanColumn } from "./kanban/OptimizedKanbanColumn";
import { useKanbanData } from "./kanban/useKanbanData";
import { useRealtimeServices } from "@/hooks/useRealtimeServices";
import { CustomDateRange, PeriodOption } from "./kanban/CompletedPeriodFilter";
import type { Service } from "@/types/services";
import { hasEffectiveSearchTerm } from "@/utils/serviceSearch";
import { mergeFinalizedServices } from "@/utils/kanbanFinalized";

interface KanbanBoardProps {
  searchTerm: string;
}

function matchesPeriod(
  rawDate: string | undefined,
  period: PeriodOption,
  customDateRange?: CustomDateRange
): boolean {
  if (!rawDate) return true;
  const parsed = new Date(rawDate);
  if (isNaN(parsed.getTime())) return true;

  switch (period) {
    case "today":
      return isToday(parsed);
    case "yesterday":
      return isYesterday(parsed);
    case "week":
      return isThisWeek(parsed, { weekStartsOn: 1 });
    case "month":
      return isThisMonth(parsed);
    case "custom":
      if (customDateRange?.from && customDateRange?.to) {
        const start = new Date(customDateRange.from);
        start.setHours(0, 0, 0, 0);
        const end = new Date(customDateRange.to);
        end.setHours(23, 59, 59, 999);
        return isWithinInterval(parsed, { start, end });
      }
      return true;
    default:
      return true;
  }
}

const KanbanBoardInner = ({ searchTerm }: KanbanBoardProps) => {
  useRealtimeServices();

  const { servicesByStatus, selectedServices, handleServiceSelect, fetchServices } =
    useKanbanData(searchTerm);

  const [completedPeriod, setCompletedPeriod] = useState<PeriodOption>("today");
  const [customDateRange, setCustomDateRange] = useState<CustomDateRange | undefined>();

  const completedTitle = useMemo(() => {
    switch (completedPeriod) {
      case "today":
        return "Finalizado hoje";
      case "yesterday":
        return "Finalizado ontem";
      case "week":
        return "Finalizado esta semana";
      case "month":
        return "Finalizado este mês";
      case "custom":
        if (customDateRange?.from && customDateRange?.to) {
          return `Finalizado: ${format(customDateRange.from, "dd/MM")} – ${format(
            customDateRange.to,
            "dd/MM"
          )}`;
        }
        return "Finalizados";
      default:
        return "Finalizados";
    }
  }, [completedPeriod, customDateRange]);

  const hasActiveSearch = hasEffectiveSearchTerm(searchTerm);

  const completedServices = useMemo(() => {
    const completed = servicesByStatus.completed || [];
    if (hasActiveSearch) return completed;

    return completed.filter((service: Service) =>
      matchesPeriod(
        service.completed_at ?? service.updated_at ?? service.created_at,
        completedPeriod,
        customDateRange
      )
    );
  }, [servicesByStatus.completed, hasActiveSearch, completedPeriod, customDateRange]);

  const failedServices = useMemo(() => {
    const cancelled = servicesByStatus.cancelled || [];
    if (hasActiveSearch) return cancelled;

    return cancelled.filter((service: Service) =>
      matchesPeriod(
        service.failure_details?.completedAt ?? service.updated_at ?? service.created_at,
        completedPeriod,
        customDateRange
      )
    );
  }, [servicesByStatus.cancelled, hasActiveSearch, completedPeriod, customDateRange]);

  const finalizedServices = useMemo(() => {
    return mergeFinalizedServices(completedServices, failedServices);
  }, [completedServices, failedServices]);

  const columns = useMemo(
    () => [
      { id: "not-assigned", title: "Não Atribuído" },
      { id: "assigned", title: "Atribuído" },
      { id: "accepted", title: "Aceito" },
      { id: "in-transit", title: "Em deslocamento" },
      { id: "completed", title: completedTitle },
    ],
    [completedTitle]
  );

  const handlePeriodChange = (period: PeriodOption, range?: CustomDateRange) => {
    setCompletedPeriod(period);
    if (range) {
      setCustomDateRange(range);
    }
  };

  return (
    <div className="flex-1 w-full h-full overflow-hidden">
      <div className="flex h-full px-2 space-x-2 overflow-x-auto min-w-full">
        {columns.map((column) => (
          <OptimizedKanbanColumn
            key={column.id}
            id={column.id}
            title={column.title}
            services={
              column.id === "completed"
                ? finalizedServices
                : servicesByStatus[column.id] || []
            }
            failedCount={column.id === "completed" ? failedServices.length : 0}
            selectedServices={selectedServices}
            onServiceSelect={handleServiceSelect}
            onServiceUpdate={fetchServices}
            currentPeriod={column.id === "completed" ? completedPeriod : undefined}
            customDateRange={column.id === "completed" ? customDateRange : undefined}
            onPeriodChange={column.id === "completed" ? handlePeriodChange : undefined}
          />
        ))}
      </div>
    </div>
  );
};

export const KanbanBoard = memo(KanbanBoardInner);
