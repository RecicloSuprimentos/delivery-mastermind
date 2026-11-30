import { Input } from "@/components/ui/input";
import InputMask from 'react-input-mask';
import { useState, useEffect, useRef } from 'react';
import { useToast } from "@/components/ui/use-toast";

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
  onEmailChange
}: CustomerInfoFieldsProps) => {
  const [mask, setMask] = useState("(99) 9999-9999");
  const { toast } = useToast();
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Remove todos os caracteres não numéricos
    const digits = phone.replace(/\D/g, '');
    
    // Verifica se é celular (começa com 9) ou telefone fixo para atualizar a máscara dinamicamente
    if (digits.length > 2) {
      const isCellPhone = digits.substring(2, 3) === '9';
      setMask(isCellPhone ? "(99) 99999-9999" : "(99) 9999-9999");
    }
  }, [phone]);

  const handlePhoneBlur = () => {
    const digits = phone.replace(/\D/g, '');
    // Valida apenas se houver algum dígito preenchido
    if (digits.length > 0) {
      const isCellPhone = digits.length > 2 && digits.substring(2, 3) === '9';
      
      if (digits.length !== (isCellPhone ? 11 : 10)) {
        toast({
          title: "Erro no telefone",
          description: isCellPhone 
            ? "Celular deve ter 11 dígitos (incluindo DDD)" 
            : "Telefone fixo deve ter 10 dígitos (incluindo DDD)",
          variant: "destructive",
        });
      }
    }
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onPhoneChange(e.target.value);
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = e.target;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    onCustomerNameChange(e.target.value.toUpperCase());
    requestAnimationFrame(() => {
      if (nameRef.current) {
        nameRef.current.setSelectionRange(start, end);
      }
    });
  };

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = e.target;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    onEmailChange(e.target.value.toLowerCase());
    requestAnimationFrame(() => {
      if (emailRef.current) {
        emailRef.current.setSelectionRange(start, end);
      }
    });
  };

  return (
    <div className="space-y-2">
      <div className="space-y-2">
        <label className="text-sm font-medium">Nome do Cliente</label>
        <Input
          required
          ref={nameRef}
          value={customerName}
          onChange={handleNameChange}
          placeholder="Nome completo"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-2">
          <label className="text-sm font-medium">Telefone</label>
          <InputMask
            mask={mask}
            value={phone}
            onChange={handlePhoneChange}
            onBlur={handlePhoneBlur}
          >
            {(inputProps: any) => (
              <Input
                {...inputProps}
                required
                placeholder="(00) 0000-0000"
              />
            )}
          </InputMask>
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium">E-mail</label>
          <Input
            type="email"
            ref={emailRef}
            value={email}
            onChange={handleEmailChange}
            placeholder="email@exemplo.com"
          />
        </div>
      </div>
    </div>
  );
};

export default CustomerInfoFields;