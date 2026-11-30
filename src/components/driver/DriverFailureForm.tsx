import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import type { DriverService, FailureReasonOption } from "@/types/driver";
import type { CompressedImageResult } from "@/utils/imageCompression";
import { getBrowserCoordinates } from "@/utils/imageCompression";
import { PhotoProofPicker } from "./PhotoProofPicker";

interface DriverFailureFormProps {
  token: string;
  service: DriverService;
  failureReasons: FailureReasonOption[];
  onSuccess: () => void;
  onCancel: () => void;
}

export const DriverFailureForm = ({
  token,
  service,
  failureReasons,
  onSuccess,
  onCancel,
}: DriverFailureFormProps) => {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reasonId, setReasonId] = useState("");
  const [observations, setObservations] = useState("");
  const [photo, setPhoto] = useState<CompressedImageResult | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasonId) {
      toast({
        variant: "destructive",
        title: "Selecione o motivo",
        description: "Informe por que não foi possível concluir o serviço.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const coords = await getBrowserCoordinates();
      const res = await fetch("/api/driver/fail-service", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          service_id: service.id,
          reason_id: reasonId,
          observations: observations.trim() || null,
          photo_base64: photo?.base64 || null,
          photo_mime_type: photo?.mimeType || null,
          ...(coords || {}),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Não foi possível registrar a ocorrência.");
      }

      toast({
        title: "Ocorrência registrada",
        description: `Serviço #${service.service_id} marcado como não realizado.`,
      });
      onSuccess();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Erro ao registrar ocorrência",
        description: err?.message || "Verifique sua conexão e tente novamente.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-gray-800">Motivo *</label>
        <Select value={reasonId} onValueChange={setReasonId} disabled={isSubmitting}>
          <SelectTrigger className="h-12 text-base">
            <SelectValue placeholder="Selecione o motivo" />
          </SelectTrigger>
          <SelectContent className="bg-white">
            {failureReasons.map((reason) => (
              <SelectItem key={reason.id} value={reason.id}>
                {reason.reason}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="driver-failure-obs" className="text-sm font-medium text-gray-800">
          Observações (opcional)
        </label>
        <Textarea
          id="driver-failure-obs"
          value={observations}
          onChange={(e) => setObservations(e.target.value)}
          placeholder="Descreva o ocorrido (ex: portão fechado, ninguém atendeu)..."
          maxLength={200}
          rows={3}
          className="text-base resize-none"
          disabled={isSubmitting}
        />
      </div>

      <PhotoProofPicker
        value={photo}
        onChange={setPhoto}
        disabled={isSubmitting}
        label="Foto do local / fachada (opcional)"
      />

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
          variant="destructive"
          className="h-12 text-base"
          disabled={isSubmitting}
        >
          {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Confirmar
        </Button>
      </div>
    </form>
  );
};
