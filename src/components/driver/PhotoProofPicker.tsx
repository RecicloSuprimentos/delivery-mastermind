import { useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { compressImageFile, type CompressedImageResult } from "@/utils/imageCompression";
import { useToast } from "@/hooks/use-toast";

interface PhotoProofPickerProps {
  value: CompressedImageResult | null;
  onChange: (photo: CompressedImageResult | null) => void;
  disabled?: boolean;
  label?: string;
}

export const PhotoProofPicker = ({
  value,
  onChange,
  disabled,
  label = "Foto do comprovante (opcional)",
}: PhotoProofPickerProps) => {
  const { toast } = useToast();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setIsProcessing(true);
    try {
      const compressed = await compressImageFile(file);
      onChange(compressed);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Erro na imagem",
        description: err?.message || "Não foi possível processar a foto.",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium block text-gray-800">{label}</label>

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
        disabled={disabled || isProcessing}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        disabled={disabled || isProcessing}
      />

      {value ? (
        <div className="relative rounded-xl border border-gray-200 overflow-hidden bg-gray-50 p-2">
          <img
            src={value.previewUrl}
            alt="Prévia do comprovante"
            className="w-full max-h-48 object-contain rounded-lg bg-black/5"
          />
          <div className="flex items-center justify-between mt-2 px-1">
            <span className="text-xs text-gray-500">
              Pronta para envio ({Math.max(1, Math.round(value.sizeBytes / 1024))} KB)
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-red-600 hover:text-red-700 hover:bg-red-50 h-8 px-2"
              onClick={() => onChange(null)}
              disabled={disabled}
            >
              <Trash2 className="w-4 h-4 mr-1" />
              Remover
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-12 flex items-center justify-center gap-2 border-dashed border-2"
            onClick={() => cameraInputRef.current?.click()}
            disabled={disabled || isProcessing}
          >
            {isProcessing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Camera className="w-5 h-5 text-primary" />
            )}
            <span className="text-sm font-medium">Tirar foto</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-12 flex items-center justify-center gap-2 border-dashed border-2"
            onClick={() => galleryInputRef.current?.click()}
            disabled={disabled || isProcessing}
          >
            {isProcessing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ImagePlus className="w-5 h-5 text-primary" />
            )}
            <span className="text-sm font-medium">Galeria</span>
          </Button>
        </div>
      )}
    </div>
  );
};
