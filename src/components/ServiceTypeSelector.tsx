interface ServiceTypeSelectorProps {
  value: "coleta" | "entrega" | null;
  onChange: (value: "coleta" | "entrega") => void;
}

const ServiceTypeSelector = ({ value, onChange }: ServiceTypeSelectorProps) => {
  return (
    <div className="space-y-1.5">
      <label className="block text-[13px] font-medium text-[#323338]">
        Tipo de serviço <span className="text-[#E2445C]">*</span>
      </label>

      <div
        className="grid grid-cols-2 rounded-[4px] border border-[#C3C6D4] overflow-hidden bg-white"
        role="radiogroup"
        aria-label="Tipo de serviço"
      >
        <button
          type="button"
          role="radio"
          aria-checked={value === "entrega"}
          onClick={() => onChange("entrega")}
          className={`h-10 px-4 text-sm font-medium transition-colors ${
            value === "entrega"
              ? "bg-[#00C875] text-white font-semibold"
              : "bg-white text-[#323338] hover:bg-[#F6F7FB]"
          }`}
        >
          Entrega
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={value === "coleta"}
          onClick={() => onChange("coleta")}
          className={`h-10 px-4 text-sm font-medium border-l border-[#C3C6D4] transition-colors ${
            value === "coleta"
              ? "bg-[#579BFC] text-white font-semibold"
              : "bg-white text-[#323338] hover:bg-[#F6F7FB]"
          }`}
        >
          Coleta
        </button>
      </div>
    </div>
  );
};

export default ServiceTypeSelector;
