import { Crosshair } from "lucide-react";

interface MapControlsProps {
  showServices: boolean;
  setShowServices: (show: boolean) => void;
  showBases: boolean;
  setShowBases: (show: boolean) => void;
  showUnassignedServices: boolean;
  setShowUnassignedServices: (show: boolean) => void;
  showAgents: boolean;
  setShowAgents: (show: boolean) => void;
  hasAgentGps: boolean;
  onRecenter: () => void;
}

interface PillToggleProps {
  active: boolean;
  onClick: () => void;
  dotColor: string;
  label: string;
}

function PillToggle({ active, onClick, dotColor, label }: PillToggleProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
        active
          ? "bg-gray-900 text-white shadow-sm"
          : "text-gray-600 hover:bg-gray-100/90"
      }`}
    >
      <span
        className="h-2 w-2 rounded-full shrink-0"
        style={{ backgroundColor: dotColor }}
      />
      <span>{label}</span>
    </button>
  );
}

export function MapControls({
  showServices,
  setShowServices,
  showBases,
  setShowBases,
  showUnassignedServices,
  setShowUnassignedServices,
  showAgents,
  setShowAgents,
  hasAgentGps,
  onRecenter,
}: MapControlsProps) {
  return (
    <div className="absolute top-3 left-3 right-14 z-10 flex flex-wrap items-center gap-1.5">
      <div className="flex flex-wrap items-center gap-1 rounded-2xl bg-white/90 backdrop-blur-md p-1.5 border border-gray-200/80 shadow-sm">
        <PillToggle
          active={showServices}
          onClick={() => setShowServices(!showServices)}
          dotColor="#00C875"
          label="Paradas"
        />
        <PillToggle
          active={showBases}
          onClick={() => setShowBases(!showBases)}
          dotColor="#0EA5E9"
          label="Base"
        />
        <PillToggle
          active={showUnassignedServices}
          onClick={() => setShowUnassignedServices(!showUnassignedServices)}
          dotColor="#C4C4C4"
          label="Sem rota"
        />
        {hasAgentGps && (
          <PillToggle
            active={showAgents}
            onClick={() => setShowAgents(!showAgents)}
            dotColor="#2563EB"
            label="GPS"
          />
        )}
      </div>

      <button
        type="button"
        onClick={onRecenter}
        title="Centralizar mapa nos pontos visíveis"
        className="inline-flex items-center gap-1.5 rounded-full bg-white/90 backdrop-blur-md px-3 py-1.5 text-xs font-medium text-gray-700 border border-gray-200/80 shadow-sm hover:bg-white transition-colors"
      >
        <Crosshair className="h-3.5 w-3.5 text-vibe-blue" />
        Centralizar
      </button>
    </div>
  );
}
