import { CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PackageCheck, SendToBack, Sparkles, X } from "lucide-react";

interface ServiceCardHeaderProps {
  onClose?: () => void;
  isEditing?: boolean;
  serviceType?: "coleta" | "entrega" | null;
  serviceId?: string;
}

const ServiceCardHeader = ({
  onClose,
  isEditing,
  serviceType,
  serviceId,
}: ServiceCardHeaderProps) => {
  const accentColor =
    serviceType === "coleta"
      ? "bg-vibe-blue"
      : serviceType === "entrega"
      ? "bg-vibe-done"
      : "bg-slate-300";

  const iconBg =
    serviceType === "coleta"
      ? "bg-vibe-blue/15 text-vibe-blue"
      : serviceType === "entrega"
      ? "bg-vibe-done/15 text-vibe-done"
      : "bg-slate-100 text-slate-600";

  const HeaderIcon =
    serviceType === "coleta"
      ? SendToBack
      : serviceType === "entrega"
      ? PackageCheck
      : Sparkles;

  return (
    <div className="overflow-hidden rounded-t-xl">
      {/* Faixa superior vibrante estilo monday.com Vibe */}
      <div className={`h-2 w-full transition-colors duration-200 ${accentColor}`} />
      <CardHeader className="flex flex-row items-center justify-between space-y-0 px-6 py-4 border-b border-slate-100 bg-white">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`p-2.5 rounded-xl shrink-0 transition-colors ${iconBg}`}>
            <HeaderIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <CardTitle className="text-lg font-bold text-slate-900">
                {isEditing ? "Editar Serviço" : "Novo Serviço"}
              </CardTitle>
              {isEditing && serviceId ? (
                <Badge
                  variant="secondary"
                  className="font-mono text-xs bg-slate-100 text-slate-700 border border-slate-200"
                >
                  #{serviceId}
                </Badge>
              ) : (
                <Badge
                  variant="secondary"
                  className="text-[11px] font-medium bg-vibe-bg text-slate-500 border border-slate-200/80"
                >
                  Código automático
                </Badge>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Preencha os dados do cliente e defina como o agente deve finalizar em rota
            </p>
          </div>
        </div>

        {onClose && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-9 w-9 rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 shrink-0"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </CardHeader>
    </div>
  );
};

export default ServiceCardHeader;
