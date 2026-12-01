import { X } from "lucide-react";

interface ServiceCardHeaderProps {
  onClose?: () => void;
  isEditing?: boolean;
  serviceId?: string;
}

const ServiceCardHeader = ({
  onClose,
  isEditing,
  serviceId,
}: ServiceCardHeaderProps) => {
  return (
    <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-[#E6E9EF] bg-white rounded-t-lg">
      <div className="flex items-center gap-2.5 min-w-0">
        <h2 className="text-[18px] font-semibold text-[#323338] tracking-tight truncate">
          {isEditing ? "Editar serviço" : "Novo serviço"}
        </h2>
        {isEditing && serviceId && (
          <span className="inline-flex items-center rounded-[4px] bg-[#F6F7FB] border border-[#D0D4E4] px-2 py-0.5 font-mono text-xs font-medium text-[#676879]">
            #{serviceId}
          </span>
        )}
      </div>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-[4px] text-[#676879] hover:bg-[#DCDEE6] hover:text-[#323338] transition-colors shrink-0"
          aria-label="Fechar"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
};

export default ServiceCardHeader;
