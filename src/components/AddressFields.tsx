import InputMask from "react-input-mask";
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
  { label: "Manhã", value: "09:00 às 13:30" },
  { label: "Tarde", value: "14:00 às 18:30" },
  { label: "Comercial", value: "09:00 às 18:30" },
];

const INPUT_CLASS =
  "h-9 rounded-[4px] border-[#C3C6D4] bg-white text-[#323338] placeholder:text-[#676879]/70 focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:border-[#0073EA]";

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
    <div className="space-y-3 pt-4 border-t border-[#E6E9EF]">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-[13px] font-medium text-[#323338]">
            Endereço <span className="text-[#E2445C]">*</span>
          </label>
          {hasLocation ? (
            <span className="text-xs font-medium text-[#00854D]">
              Localizado no mapa
            </span>
          ) : address.trim().length > 0 ? (
            <span className="text-xs font-medium text-[#B86D00]">
              Selecione uma sugestão da lista
            </span>
          ) : null}
        </div>
        <AddressSearch
          value={address}
          onChange={onAddressChange}
          onLocationSelect={onLocationSelect}
          hasLocation={hasLocation}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="block text-[13px] font-medium text-[#323338]">
            Complemento
          </label>
          <Input
            value={complement}
            onChange={(e) => onComplementChange(e.target.value)}
            placeholder="Apto, sala, bloco..."
            className={INPUT_CLASS}
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-[13px] font-medium text-[#323338]">
            Janela de horário
          </label>
          <InputMask
            mask="99:99 às 99:99"
            value={timeWindow}
            onChange={(e) => onTimeWindowChange(e.target.value)}
          >
            {(inputProps: Record<string, unknown>) => (
              <Input
                {...inputProps}
                placeholder="09:00 às 18:30"
                className={INPUT_CLASS}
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
                  title={preset.value}
                  onClick={() =>
                    onTimeWindowChange(active ? "" : preset.value)
                  }
                  className={`h-6 px-2.5 rounded-[4px] text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#CCE5FF] text-[#0060B9]"
                      : "bg-[#F6F7FB] text-[#676879] hover:bg-[#E6E9EF] hover:text-[#323338]"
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
