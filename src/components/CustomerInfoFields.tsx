import { useEffect, useState } from "react";
import InputMask from "react-input-mask";
import { Mail, Phone, User } from "lucide-react";
import { Input } from "@/components/ui/input";

interface CustomerInfoFieldsProps {
  customerName: string;
  onCustomerNameChange: (value: string) => void;
  phone: string;
  onPhoneChange: (value: string) => void;
  email: string;
  onEmailChange: (value: string) => void;
}

const CustomerInfoFields = ({
  customerName,
  onCustomerNameChange,
  phone,
  onPhoneChange,
  email,
  onEmailChange,
}: CustomerInfoFieldsProps) => {
  const [mask, setMask] = useState("(99) 9999-9999");
  const [phoneError, setPhoneError] = useState<string | null>(null);

  useEffect(() => {
    const digits = phone.replace(/\D/g, "");
    if (digits.length > 2) {
      const isCellPhone = digits.substring(2, 3) === "9";
      setMask(isCellPhone ? "(99) 99999-9999" : "(99) 9999-9999");
    }
    if (phoneError) {
      const isCellPhone = digits.length > 2 && digits.substring(2, 3) === "9";
      if (digits.length === 0 || digits.length === (isCellPhone ? 11 : 10)) {
        setPhoneError(null);
      }
    }
  }, [phone, phoneError]);

  const handlePhoneBlur = () => {
    const digits = phone.replace(/\D/g, "");
    if (digits.length === 0) {
      setPhoneError(null);
      return;
    }

    const isCellPhone = digits.length > 2 && digits.substring(2, 3) === "9";
    const expectedDigits = isCellPhone ? 11 : 10;
    if (digits.length !== expectedDigits) {
      setPhoneError(
        isCellPhone
          ? "Celular precisa de 11 dígitos (com DDD)"
          : "Telefone precisa de 10 dígitos (com DDD)"
      );
    } else {
      setPhoneError(null);
    }
  };

  return (
    <div className="rounded-xl bg-vibe-bg/80 border border-slate-200/80 p-3.5 space-y-3">
      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
        <User className="h-3.5 w-3.5 text-vibe-blue" />
        <span>2. Dados do Cliente</span>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-slate-700">
          Nome do Cliente *
        </label>
        <Input
          required
          value={customerName}
          onChange={(e) => onCustomerNameChange(e.target.value)}
          placeholder="Ex: Maria da Silva ou Empresa Ltda"
          className="bg-white border-slate-200 focus-visible:ring-vibe-blue"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1">
            <Phone className="h-3 w-3 text-slate-400" />
            <span>Telefone *</span>
          </label>
          <InputMask
            mask={mask}
            value={phone}
            onChange={(e) => onPhoneChange(e.target.value)}
            onBlur={handlePhoneBlur}
          >
            {(inputProps: Record<string, unknown>) => (
              <Input
                {...inputProps}
                required
                placeholder="(00) 00000-0000"
                className={`bg-white ${
                  phoneError
                    ? "border-vibe-stuck focus-visible:ring-vibe-stuck"
                    : "border-slate-200 focus-visible:ring-vibe-blue"
                }`}
              />
            )}
          </InputMask>
          {phoneError && (
            <p className="text-[11px] font-medium text-vibe-stuck">{phoneError}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1">
            <Mail className="h-3 w-3 text-slate-400" />
            <span>E-mail (opcional)</span>
          </label>
          <Input
            type="email"
            value={email}
            onChange={(e) => onEmailChange(e.target.value.toLowerCase())}
            placeholder="email@exemplo.com"
            className="bg-white border-slate-200 focus-visible:ring-vibe-blue"
          />
        </div>
      </div>
    </div>
  );
};

export default CustomerInfoFields;
