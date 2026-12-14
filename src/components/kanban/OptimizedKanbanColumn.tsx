import React, { memo } from "react";
import ServiceCard from "../ServiceCard";
import type { Service } from "@/types/services";
import { CompletedPeriodFilter, PeriodOption, CustomDateRange } from "./CompletedPeriodFilter";

interface OptimizedKanbanColumnProps {
  id: string;
  title: string;
  services: Service[];
  failedCount?: number;
  selectedServices: string[];
  onServiceSelect: (serviceId: string) => void;
  onServiceUpdate: () => void;
  currentPeriod?: PeriodOption;
  customDateRange?: CustomDateRange;
  onPeriodChange?: (period: PeriodOption, range?: CustomDateRange) => void;
}

const getVibeColors = (id: string) => {
  switch(id) {
    case 'not-assigned': return { header: 'border-t-[#C4C4C4]', badge: 'bg-[#C4C4C4] text-white' };
    case 'assigned': return { header: 'border-t-vibe-blue', badge: 'bg-vibe-blue text-white' };
    case 'accepted': return { header: 'border-t-vibe-purple', badge: 'bg-vibe-purple text-white' };
    case 'in-transit': return { header: 'border-t-vibe-working', badge: 'bg-vibe-working text-white' };
    case 'completed': return { header: 'border-t-vibe-done', badge: 'bg-vibe-done text-white' };
    default: return { header: 'border-t-gray-300', badge: 'bg-gray-300 text-white' };
  }
};

/**
 * Componente otimizado da coluna Kanban com React.memo
 * Evita re-renders desnecessários quando props não mudam
 */
export const OptimizedKanbanColumn = memo(({
  id,
  title,
  services,
  failedCount = 0,
  selectedServices,
  onServiceSelect,
  onServiceUpdate,
  currentPeriod,
  customDateRange,
  onPeriodChange
}: OptimizedKanbanColumnProps) => {
  const colors = getVibeColors(id);

  return (
    <div className="flex-1 min-w-[220px] max-w-[350px] flex flex-col">
      <div className={`flex items-center justify-between mb-4 pb-2 border-t-4 pt-3 ${colors.header} bg-transparent gap-2`}>
        <h2 className="font-bold text-[15px] text-gray-800 tracking-tight flex items-center gap-1 truncate">
          {title}
        </h2>
        <div className="flex items-center gap-1.5 shrink-0">
          {id === "completed" && failedCount > 0 && (
            <span
              className="bg-vibe-stuck/15 text-vibe-stuck text-[11px] px-2 py-0.5 rounded-full font-semibold"
              title={`${failedCount} serviço(s) não realizado(s) neste período`}
            >
              {failedCount} não realiz.
            </span>
          )}
          <span className={`${colors.badge} text-xs px-2.5 py-0.5 rounded-full font-bold shadow-sm`}>
            {services.length}
          </span>
          {id === "completed" && onPeriodChange && currentPeriod && (
            <CompletedPeriodFilter 
              currentPeriod={currentPeriod}
              customDateRange={customDateRange}
              onPeriodChange={onPeriodChange}
            />
          )}
        </div>
      </div>
      <div className="bg-transparent flex-1 min-h-[calc(100vh-12rem)] overflow-y-auto px-1">
        <div className="space-y-3 pb-4">
          {services.map((service) => (
            <ServiceCard
              key={service.id}
              service={service}
              onUpdate={onServiceUpdate}
              isSelected={selectedServices.includes(service.id)}
              onSelect={onServiceSelect}
            />
          ))}
        </div>
      </div>
    </div>
  );
});

OptimizedKanbanColumn.displayName = "OptimizedKanbanColumn";