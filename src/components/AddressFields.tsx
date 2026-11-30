import InputMask from "react-input-mask";
import { Clock, MapPin } from "lucide-react";
import { Input } from "@/components/ui/input";
import AddressSearch from "./AddressSearch";

interface Location {
  lat: number;
  lng: number;
}

interface AddressFieldsProps {
  address: string;
  onAddressChange: (value: string) => void;
  location: Location | null;
  onLocationSelect: (location: Location | null) => void;
  complement: string;
  onComplementChange: (value: string) => void;
  timeWindow: string;
  onTimeWindowChange: (value: string) => void;
}

const TIME_WINDOW_PRESETS = [
  { label: "Manhã", value: "08:00 às 12:00" },
  { label: "Tarde", value: "13:00 às 18:00" },
  { label: "Comercial", value: "08:00 às 18:00" },
];

const AddressFields = ({
  address,
  onAddressChange,
  location,
  onLocationSelect,
  complement,
  onComplementChange,
  timeWindow,
  onTimeWindowChange,
}: AddressFieldsProps) => {
  const hasLocation = !!location;

  return (
    <div className="rounded-xl bg-vibe-bg/80 border border-slate-200/80 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
          <MapPin className="h-3.5 w-3.5 text-vibe-done" />
          <span>3. Local e Horário</span>
        </div>

        {hasLocation ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-vibe-done/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#008f53]">
            ✓ Localizado no mapa
          </span>
        ) : address.trim().length > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-vibe-working/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#b86d00]">
            Selecione na lista do Google
          </span>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-slate-700">Endereço *</label>
        <AddressSearch
          value={address}
          onChange={onAddressChange}
          onLocationSelect={onLocationSelect}
          hasLocation={hasLocation}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700">
            Complemento (opcional)
          </label>
          <Input
            value={complement}
            onChange={(e) => onComplementChange(e.target.value)}
            placeholder="Apto, sala, bloco..."
            className="bg-white border-slate-200 focus-visible:ring-vibe-blue"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1">
            <Clock className="h-3 w-3 text-slate-400" />
            <span>Janela de Horário (opcional)</span>
          </label>
          <InputMask
            mask="99:99 às 99:99"
            value={timeWindow}
            onChange={(e) => onTimeWindowChange(e.target.value)}
          >
            {(inputProps: Record<string, unknown>) => (
              <Input
                {...inputProps}
                placeholder="14:00 às 18:00"
                className="bg-white border-slate-200 focus-visible:ring-vibe-blue"
              />
            )}
          </InputMask>
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {TIME_WINDOW_PRESETS.map((preset) => {
              const active = timeWindow === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() =>
                    onTimeWindowChange(active ? "" : preset.value)
                  }
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                    active
                      ? "bg-vibe-blue text-white"
                      : "bg-white border border-slate-200 text-slate-600 hover:border-vibe-blue/60 hover:text-vibe-blue"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AddressFields;
