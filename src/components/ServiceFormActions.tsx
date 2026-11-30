import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ServiceFormActionsProps {
  onClose?: () => void;
  isEditing?: boolean;
  isSubmitting?: boolean;
  serviceType?: "coleta" | "entrega" | null;
}

const ServiceFormActions = ({
  onClose,
  isEditing,
  isSubmitting,
  serviceType,
}: ServiceFormActionsProps) => {
  const submitStyle =
    serviceType === "coleta"
      ? "bg-vibe-blue hover:bg-[#4288eb] text-white"
      : "bg-vibe-done hover:bg-[#00b368] text-white";

  return (
    <div className="sticky bottom-0 z-10 flex items-center justify-between gap-3 border-t border-slate-200 bg-white/95 backdrop-blur-sm px-6 py-3.5 rounded-b-xl">
      <span className="hidden sm:inline text-xs text-slate-500">
        Campos com <strong className="text-slate-700">*</strong> são obrigatórios
      </span>

      <div className="flex items-center justify-end gap-2.5 ml-auto">
        {onClose && (
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
            className="border-slate-200 text-slate-700 hover:bg-slate-100"
          >
            Cancelar
          </Button>
        )}
        <Button
          type="submit"
          disabled={isSubmitting}
          className={`font-semibold shadow-sm gap-1.5 px-5 ${submitStyle}`}
        >
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4" />
          )}
          <span>{isEditing ? "Salvar Alterações" : "Criar Serviço"}</span>
        </Button>
      </div>
    </div>
  );
};

export default ServiceFormActions;
