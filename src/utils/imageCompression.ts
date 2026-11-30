export interface CompressedImageResult {
  base64: string;
  mimeType: string;
  previewUrl: string;
  sizeBytes: number;
}

/**
 * Redimensiona e comprime imagens da câmera do celular para envio rápido via 4G.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 1280,
  quality = 0.78
): Promise<CompressedImageResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Não foi possível ler o arquivo de imagem."));
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const img = new Image();
      img.onerror = () => reject(new Error("Arquivo selecionado não é uma imagem válida."));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Erro ao processar imagem no navegador."));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const outputMime = "image/jpeg";
        const compressedDataUrl = canvas.toDataURL(outputMime, quality);
        const base64 = compressedDataUrl.split(",")[1] || "";
        const sizeBytes = Math.round((base64.length * 3) / 4);

        resolve({
          base64,
          mimeType: outputMime,
          previewUrl: compressedDataUrl,
          sizeBytes,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Captura silenciosa da geolocalização atual (não bloqueante se o usuário negar).
 */
export async function getBrowserCoordinates(): Promise<{ latitude: number; longitude: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return null;
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }),
      () => resolve(null),
      { timeout: 4000, maximumAge: 60000, enableHighAccuracy: true }
    );
  });
}
