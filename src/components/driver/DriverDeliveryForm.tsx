import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import type { DriverService, PaymentMethodOption } from "@/types/driver";
import type { CompressedImageResult } from "@/utils/imageCompression";
import { getBrowserCoordinates } from "@/utils/imageCompression";
import { PhotoProofPicker } from "./PhotoProofPicker";

interface DriverDeliveryFormProps {
  token: string;
  service: DriverService;
  paymentMethods: PaymentMethodOption[];
  onSuccess: () => void;
  onCancel: () => void;
}

export const DriverDeliveryForm = ({
  token,
  service,
  paymentMethods,
  onSuccess,
  onCancel,
}: DriverDeliveryFormProps) => {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [responsibleName, setResponsibleName] = useState("");
  const [paymentMethodId, setPaymentMethodId] = useState("");
  const [observations, setObservations] = useState("");
  const [photo, setPhoto] = useState<CompressedImageResult | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!responsibleName.trim()) {
      toast({
        variant: "destructive",
        title: "Campo obrigatório",
        description: "Informe o nome de quem recebeu a entrega.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const coords = await getBrowserCoordinates();
      const res = await fetch("/api/driver/complete-delivery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          service_id: service.id,
          responsible_name: responsibleName.trim(),
          payment_method_id: paymentMethodId || null,
          observations: observations.trim() || null,
          photo_base64: photo?.base64 || null,
          photo_mime_type: photo?.mimeType || null,
          ...(coords || {}),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Não foi possível registrar a entrega.");
      }

      toast({
        title: "Entrega confirmada!",
        description: `Serviço #${service.service_id} finalizado com sucesso.`,
      });
      onSuccess();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Erro ao registrar entrega",
        description: err?.message || "Verifique sua conexão e tente novamente.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="driver-receiver-name" className="text-sm font-medium text-gray-800">
          Nome do recebedor *
        </label>
        <Input
          id="driver-receiver-name"
          value={responsibleName}
          onChange={(e) => setResponsibleName(e.target.value)}
          placeholder="Quem recebeu?"
          className="h-12 text-base"
          required
          disabled={isSubmitting}
        />
      </div>

      {paymentMethods.length > 0 && (
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-gray-800">
            Forma de pagamento (se aplicável)
          </label>
          <Select value={paymentMethodId} onValueChange={setPaymentMethodId} disabled={isSubmitting}>
            <SelectTrigger className="h-12 text-base">
              <SelectValue placeholder="Selecione (opcional)" />
            </SelectTrigger>
            <SelectContent className="bg-white">
              {paymentMethods.map((method) => (
                <SelectItem key={method.id} value={method.id}>
                  {method.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="driver-delivery-obs" className="text-sm font-medium text-gray-800">
          Observações (opcional)
        </label>
        <Textarea
          id="driver-delivery-obs"
          value={observations}
          onChange={(e) => setObservations(e.target.value)}
          placeholder="Alguma anotação sobre a entrega..."
          rows={2}
          className="text-base resize-none"
          disabled={isSubmitting}
        />
      </div>

      <PhotoProofPicker value={photo} onChange={setPhoto} disabled={isSubmitting} />

      <div className="grid grid-cols-2 gap-3 pt-2">
        <Button
          type="button"
          variant="outline"
          className="h-12 text-base"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          className="h-12 text-base bg-green-600 hover:bg-green-700 text-white"
          disabled={isSubmitting}
        >
          {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Confirmar
        </Button>
      </div>
    </form>
  );
};
