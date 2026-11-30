import { Check, PackageCheck, SendToBack } from "lucide-react";

interface ServiceTypeSelectorProps {
  value: "coleta" | "entrega" | null;
  onChange: (value: "coleta" | "entrega") => void;
}

const SERVICE_TYPE_OPTIONS = [
  {
    value: "entrega" as const,
    label: "Entrega",
    subtitle: "Levar pedido ao cliente",
    Icon: PackageCheck,
    activeCard:
      "border-vibe-done bg-vibe-done/10 ring-2 ring-vibe-done/30 text-slate-900",
    activeIcon: "bg-vibe-done text-white",
    checkBg: "bg-vibe-done text-white",
  },
  {
    value: "coleta" as const,
    label: "Coleta",
    subtitle: "Retirar itens no cliente",
    Icon: SendToBack,
    activeCard:
      "border-vibe-blue bg-vibe-blue/10 ring-2 ring-vibe-blue/30 text-slate-900",
    activeIcon: "bg-vibe-blue text-white",
    checkBg: "bg-vibe-blue text-white",
  },
];

const ServiceTypeSelector = ({ value, onChange }: ServiceTypeSelectorProps) => {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
          1. Tipo de Serviço *
        </label>
        {!value && (
          <span className="text-[11px] font-medium text-vibe-working">
            Escolha para liberar as ações
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Tipo de serviço">
        {SERVICE_TYPE_OPTIONS.map((option) => {
          const selected = value === option.value;
          const Icon = option.Icon;

          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option.value)}
              className={`group relative flex items-center gap-3 rounded-xl border-2 p-3 text-left transition-all duration-150 ${
                selected
                  ? option.activeCard
                  : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70"
              }`}
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors ${
                  selected
                    ? option.activeIcon
                    : "bg-slate-100 text-slate-600 group-hover:bg-slate-200"
                }`}
              >
                <Icon className="h-5 w-5" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="font-bold text-sm text-slate-900">{option.label}</div>
                <div className="text-xs text-slate-500 truncate">{option.subtitle}</div>
              </div>

              {selected && (
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${option.checkBg}`}
                >
                  <Check className="h-3 w-3 stroke-[3]" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default ServiceTypeSelector;
