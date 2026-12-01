import { Loader2 } from "lucide-react";

interface ServiceFormActionsProps {
  onClose?: () => void;
  isEditing?: boolean;
  isSubmitting?: boolean;
}

const ServiceFormActions = ({
  onClose,
  isEditing,
  isSubmitting,
}: ServiceFormActionsProps) => {
  return (
    <div className="sticky bottom-0 z-10 flex items-center justify-end gap-2 border-t border-[#E6E9EF] bg-white px-6 py-3.5 rounded-b-lg">
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          className="h-9 px-4 rounded-[4px] text-sm font-medium text-[#323338] hover:bg-[#DCDEE6] transition-colors disabled:opacity-50"
        >
          Cancelar
        </button>
      )}
      <button
        type="submit"
        disabled={isSubmitting}
        className="inline-flex items-center justify-center gap-2 h-9 px-5 rounded-[4px] bg-[#0073EA] hover:bg-[#0060B9] text-sm font-medium text-white transition-colors disabled:opacity-60"
      >
        {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
        <span>{isEditing ? "Salvar alterações" : "Criar serviço"}</span>
      </button>
    </div>
  );
};

export default ServiceFormActions;
