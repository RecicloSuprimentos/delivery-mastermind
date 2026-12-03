import { useState } from "react";
import { Info, Loader2, Package } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import type { DriverService } from "@/types/driver";
import type { CompressedImageResult } from "@/utils/imageCompression";
import { getBrowserCoordinates } from "@/utils/imageCompression";
import {
  COMPLETION_ACTIONS,
  parseCompletionTemplate,
  stripObservationPrefix,
} from "@/utils/completionTemplate";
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
  const template = parseCompletionTemplate(service.completion_template);
  const isPreconfiguredCollection = template?.action === "recolher_itens";
  const suggestedItems = isPreconfiguredCollection ? template?.collected_items || "" : "";
  const extraAdminObs = stripObservationPrefix(service.observations, template, []);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [responsibleName, setResponsibleName] = useState("");
  const [collectedItems, setCollectedItems] = useState(suggestedItems);
  const [observations, setObservations] = useState("");
  const [photo, setPhoto] = useState<CompressedImageResult | null>(null);

  const isUsingSuggestedItems =
    isPreconfiguredCollection && !!suggestedItems && collectedItems === suggestedItems;

  const confirmLabel = isPreconfiguredCollection
    ? COMPLETION_ACTIONS.recolher_itens.confirmButtonLabel
    : "Confirmar";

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
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Verifique sua conexão e tente novamente.";
      toast({
        variant: "destructive",
        title: "Erro ao registrar coleta",
        description: message,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {isPreconfiguredCollection && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 flex items-start gap-2.5 text-blue-950">
          <Package className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5 text-sm">
            <p className="font-semibold">Itens pré-definidos para coleta</p>
            <p className="text-xs text-blue-800">
              Confira os itens abaixo e edite se houver alteração no local.
            </p>
          </div>
        </div>
      )}

      {extraAdminObs && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 flex items-start gap-2 text-xs text-gray-800">
          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <span className="font-semibold text-amber-900 block">
              Instrução adicional:
            </span>
            <span className="whitespace-pre-wrap break-words">{extraAdminObs}</span>
          </div>
        </div>
      )}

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
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label htmlFor="driver-collected-items" className="text-sm font-medium text-gray-800">
            Itens coletados *
          </label>
          {isUsingSuggestedItems && (
            <Badge
              variant="secondary"
              className="text-[11px] bg-blue-50 text-blue-700 border border-blue-200"
            >
              Sugerido pelo admin
            </Badge>
          )}
        </div>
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

      <div className="sticky bottom-0 bg-white pt-3 pb-1 border-t border-gray-100 grid grid-cols-2 gap-3">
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
          className="h-12 text-sm sm:text-base bg-green-600 hover:bg-green-700 text-white px-2.5 leading-tight whitespace-normal text-center"
          disabled={isSubmitting}
        >
          {isSubmitting && <Loader2 className="mr-1.5 h-4 w-4 animate-spin shrink-0" />}
          <span>{confirmLabel}</span>
        </Button>
      </div>
    </form>
  );
};
