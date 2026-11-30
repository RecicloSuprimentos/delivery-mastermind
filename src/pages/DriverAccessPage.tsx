import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

const DriverAccessPage = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [code, setCode] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");

    if (cleaned.length < 4) {
      setErrorMsg("Digite o código de 6 caracteres fornecido pelo despacho.");
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/driver/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ access_code: cleaned, log_access: false }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token) {
        const message = data.error || "Código inválido ou expirado.";
        setErrorMsg(message);
        toast({
          variant: "destructive",
          title: "Acesso negado",
          description: message,
        });
        return;
      }

      navigate(`/rota/${data.token}`);
    } catch {
      setErrorMsg("Erro de conexão. Verifique sua internet e tente novamente.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-gradient-to-b from-slate-50 to-slate-100 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-lg border border-gray-100 p-6 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 bg-primary/10 text-primary rounded-2xl flex items-center justify-center mx-auto">
            <KeyRound className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Acesso à Rota</h1>
          <p className="text-sm text-gray-600">
            Digite o código de 6 caracteres informado na ficha ou WhatsApp pela empresa.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="access-code-input" className="text-xs font-semibold uppercase tracking-wide text-gray-500 block text-center">
              Código da rota
            </label>
            <Input
              id="access-code-input"
              value={code}
              onChange={(e) => {
                setErrorMsg(null);
                setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6));
              }}
              placeholder="A3K7FQ"
              maxLength={6}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              className="h-16 text-center text-3xl font-mono font-bold tracking-[0.35em] uppercase border-2 focus-visible:ring-primary"
              disabled={isLoading}
            />
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 text-center font-medium">
              {errorMsg}
            </div>
          )}

          <Button
            type="submit"
            className="w-full h-14 text-base font-bold rounded-xl gap-2"
            disabled={isLoading || code.length < 4}
          >
            {isLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Validando...
              </>
            ) : (
              <>
                Acessar rota
                <ArrowRight className="w-5 h-5" />
              </>
            )}
          </Button>
        </form>

        <div className="flex items-center justify-center gap-1.5 text-xs text-gray-400 pt-2 border-t">
          <ShieldCheck className="w-4 h-4 text-green-600" />
          <span>Acesso temporário seguro, sem senha ou cadastro</span>
        </div>
      </div>
    </div>
  );
};

export default DriverAccessPage;
