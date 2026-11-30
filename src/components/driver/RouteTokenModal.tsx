import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Ban,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  QrCode,
  RefreshCw,
} from "lucide-react";
import { format, isValid } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import {
  ensureRouteToken,
  getDriverAccessPortalUrl,
  getDriverRouteUrl,
  revokeRouteToken,
} from "@/hooks/useRouteToken";
import type { RouteTokenRecord } from "@/types/driver";
import type { Route } from "@/types/routes";

interface RouteTokenModalProps {
  route: Route;
  isOpen: boolean;
  onClose: () => void;
  onTokenChanged?: () => void;
}

export const RouteTokenModal = ({
  route,
  isOpen,
  onClose,
  onTokenChanged,
}: RouteTokenModalProps) => {
  const { toast } = useToast();
  const [tokenData, setTokenData] = useState<RouteTokenRecord | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<"link" | "code" | null>(null);

  const loadOrCreateToken = async (forceNew = false) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const record = await ensureRouteToken(route.id, forceNew);
      setTokenData(record);
      if (forceNew) {
        onTokenChanged?.();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Erro ao gerar acesso da rota.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadOrCreateToken(false);
    }
  }, [isOpen, route.id]);

  const routeUrl = tokenData ? getDriverRouteUrl(tokenData.token) : "";
  const portalUrl = getDriverAccessPortalUrl();

  const handleCopy = async (text: string, type: "link" | "code") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      toast({
        title: type === "code" ? "Código copiado!" : "Link copiado!",
        description:
          type === "code"
            ? `Código ${text} pronto para enviar ao entregador.`
            : "Link de acesso copiado para a área de transferência.",
      });
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      toast({
        variant: "destructive",
        title: "Erro ao copiar",
        description: "Não foi possível acessar a área de transferência.",
      });
    }
  };

  const handleRegenerate = async () => {
    setIsActionLoading(true);
    try {
      const record = await ensureRouteToken(route.id, true);
      setTokenData(record);
      toast({
        title: "Novo acesso gerado",
        description: "O link e código anteriores foram revogados.",
      });
      onTokenChanged?.();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Erro",
        description: err?.message || "Não foi possível gerar novo acesso.",
      });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleRevoke = async () => {
    setIsActionLoading(true);
    try {
      await revokeRouteToken(route.id);
      setTokenData(null);
      setErrorMsg("Acesso revogado manualmente. Gere um novo link caso precise liberar novamente.");
      toast({
        title: "Acesso revogado",
        description: "O entregador não conseguirá mais acessar ou atualizar esta rota.",
      });
      onTokenChanged?.();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Erro ao revogar",
        description: err?.message || "Tente novamente.",
      });
    } finally {
      setIsActionLoading(false);
    }
  };

  const formatDateTime = (value?: string | null) => {
    if (!value) return "-";
    const d = new Date(value);
    return isValid(d) ? format(d, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR }) : "-";
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="bg-white max-w-md w-[95vw] rounded-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-primary" />
            Acesso do Entregador — {route.name}
          </DialogTitle>
          <DialogDescription>
            O entregador escaneia o QR Code ou digita o código de acesso sem precisar de login.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-gray-500">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <span className="text-sm">Gerando acesso seguro...</span>
          </div>
        ) : errorMsg ? (
          <div className="space-y-4 py-4">
            <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-900">
              {errorMsg}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>
                Fechar
              </Button>
              <Button onClick={() => loadOrCreateToken(true)} disabled={isActionLoading}>
                <RefreshCw className="w-4 h-4 mr-2" />
                Gerar novo acesso
              </Button>
            </div>
          </div>
        ) : tokenData ? (
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center bg-gray-50 p-4 rounded-xl border border-gray-200">
              <div className="flex justify-center bg-white p-3 rounded-lg border border-gray-100">
                <QRCodeSVG value={routeUrl} size={140} level="M" />
              </div>

              <div className="space-y-2 text-center sm:text-left">
                <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 block">
                  Código de acesso
                </span>
                <div className="bg-white border-2 border-primary/20 rounded-lg py-2 px-3 text-2xl font-mono font-bold tracking-[0.25em] text-primary text-center select-all">
                  {tokenData.access_code}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full h-8 text-xs gap-1.5"
                  onClick={() => handleCopy(tokenData.access_code, "code")}
                >
                  {copiedType === "code" ? (
                    <Check className="w-3.5 h-3.5 text-green-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copiar código
                </Button>
                <p className="text-[11px] text-gray-500">
                  Portal: <span className="font-medium">{portalUrl.replace(/^https?:\/\//, "")}</span>
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-600">Link direto da rota</label>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={routeUrl}
                  className="flex-1 text-xs bg-gray-50 border border-gray-200 rounded-md px-3 py-2 text-gray-700 font-mono truncate"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleCopy(routeUrl, "link")}
                  className="shrink-0 gap-1"
                >
                  {copiedType === "link" ? (
                    <Check className="w-4 h-4 text-green-600" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  Copiar
                </Button>
                <a
                  href={routeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center px-2.5 border border-gray-200 rounded-md hover:bg-gray-50 text-gray-600"
                  title="Abrir visualização do entregador"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            </div>

            <div className="text-xs text-gray-600 bg-blue-50/70 border border-blue-100 rounded-lg p-3 space-y-1">
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-blue-600" />
                <span>
                  Válido até: <strong>{formatDateTime(tokenData.expires_at)}</strong> (12h)
                </span>
              </div>
              {tokenData.last_accessed_at && (
                <div className="text-gray-500 pl-5">
                  Último acesso do entregador: {formatDateTime(tokenData.last_accessed_at)}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleRevoke}
                disabled={isActionLoading}
                className="gap-1.5"
              >
                <Ban className="w-4 h-4" />
                Revogar acesso
              </Button>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRegenerate}
                  disabled={isActionLoading}
                  className="gap-1.5"
                >
                  <RefreshCw className={`w-4 h-4 ${isActionLoading ? "animate-spin" : ""}`} />
                  Novo link
                </Button>
                <Button type="button" size="sm" onClick={onClose}>
                  Fechar
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
};
