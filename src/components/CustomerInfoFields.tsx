import { useEffect, useState } from "react";
import InputMask from "react-input-mask";
import { Input } from "@/components/ui/input";

interface CustomerInfoFieldsProps {
  customerName: string;
  onCustomerNameChange: (value: string) => void;
  phone: string;
  onPhoneChange: (value: string) => void;
  email: string;
  onEmailChange: (value: string) => void;
}

const INPUT_CLASS =
  "h-9 rounded-[4px] border-[#C3C6D4] bg-white text-[#323338] placeholder:text-[#676879]/70 focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:border-[#0073EA]";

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
          ? "Celular deve ter 11 dígitos (com DDD)"
          : "Telefone deve ter 10 dígitos (com DDD)"
      );
    } else {
      setPhoneError(null);
    }
  };

  return (
    <div className="space-y-3 pt-4 border-t border-[#E6E9EF]">
      <div className="space-y-1.5">
        <label className="block text-[13px] font-medium text-[#323338]">
          Nome do cliente <span className="text-[#E2445C]">*</span>
        </label>
        <Input
          required
          value={customerName}
          onChange={(e) => onCustomerNameChange(e.target.value)}
          placeholder="Nome completo ou empresa"
          className={INPUT_CLASS}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="block text-[13px] font-medium text-[#323338]">
            Telefone <span className="text-[#E2445C]">*</span>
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
                className={`${INPUT_CLASS} ${
                  phoneError
                    ? "border-[#E2445C] focus-visible:border-[#E2445C]"
                    : ""
                }`}
              />
            )}
          </InputMask>
          {phoneError && (
            <p className="text-xs text-[#E2445C]">{phoneError}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="block text-[13px] font-medium text-[#323338]">
            E-mail
          </label>
          <Input
            type="email"
            value={email}
            onChange={(e) => onEmailChange(e.target.value.toLowerCase())}
            placeholder="email@exemplo.com"
            className={INPUT_CLASS}
          />
        </div>
      </div>
    </div>
  );
};

export default CustomerInfoFields;
