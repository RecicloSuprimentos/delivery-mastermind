import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import type { DriverService } from "@/types/driver";
import type { CompressedImageResult } from "@/utils/imageCompression";
import { getBrowserCoordinates } from "@/utils/imageCompression";
import { PhotoProofPicker } from "./PhotoProofPicker";

interface DriverCollectionFormProps {
  token: string;
  service: DriverService;
  onSuccess: () => void;
  onCancel: () => void;
}

export const DriverCollectionForm = ({
  token,
  service,
  onSuccess,
  onCancel,
}: DriverCollectionFormProps) => {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [responsibleName, setResponsibleName] = useState("");
  const [collectedItems, setCollectedItems] = useState("");
  const [observations, setObservations] = useState("");
  const [photo, setPhoto] = useState<CompressedImageResult | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!responsibleName.trim() || !collectedItems.trim()) {
      toast({
        variant: "destructive",
        title: "Campos obrigatórios",
        description: "Informe o responsável e os itens coletados.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const coords = await getBrowserCoordinates();
      const res = await fetch("/api/driver/complete-collection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          service_id: service.id,
          responsible_name: responsibleName.trim(),
          collected_items: collectedItems.trim(),
          observations: observations.trim() || null,
          photo_base64: photo?.base64 || null,
          photo_mime_type: photo?.mimeType || null,
          ...(coords || {}),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Não foi possível registrar a coleta.");
      }

      toast({
        title: "Coleta confirmada!",
        description: `Serviço #${service.service_id} finalizado com sucesso.`,
      });
      onSuccess();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Erro ao registrar coleta",
        description: err?.message || "Verifique sua conexão e tente novamente.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="driver-collector-responsible" className="text-sm font-medium text-gray-800">
          Nome do responsável no local *
        </label>
        <Input
          id="driver-collector-responsible"
          value={responsibleName}
          onChange={(e) => setResponsibleName(e.target.value)}
          placeholder="Quem entregou os itens?"
          className="h-12 text-base"
          required
          disabled={isSubmitting}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="driver-collected-items" className="text-sm font-medium text-gray-800">
          Itens coletados *
        </label>
        <Input
          id="driver-collected-items"
          value={collectedItems}
          onChange={(e) => setCollectedItems(e.target.value)}
          placeholder="Ex: 2 toners HP, 1 cartucho"
          className="h-12 text-base"
          required
          disabled={isSubmitting}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="driver-collection-obs" className="text-sm font-medium text-gray-800">
          Observações (opcional)
        </label>
        <Textarea
          id="driver-collection-obs"
          value={observations}
          onChange={(e) => setObservations(e.target.value)}
          placeholder="Alguma anotação sobre a coleta..."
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
