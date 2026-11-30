import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DriverRouteHeader,
  type DriverStopFilter,
} from "@/components/driver/DriverRouteHeader";
import { DriverServiceItem } from "@/components/driver/DriverServiceItem";
import type { DriverRoutePayload } from "@/types/driver";

const DriverRouteView = () => {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<DriverRoutePayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorState, setErrorState] = useState<{ message: string; code?: string } | null>(null);
  const [filter, setFilter] = useState<DriverStopFilter>("pending");

  const loadRoute = useCallback(
    async (isInitial = false) => {
      if (!token) {
        setErrorState({ message: "Link inválido." });
        setIsLoading(false);
        return;
      }

      if (isInitial) setIsLoading(true);
      else setIsRefreshing(true);

      try {
        const res = await fetch("/api/driver/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            log_access: isInitial,
          }),
        });

        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErrorState({
            message: json.error || "Não foi possível acessar esta rota.",
            code: json.code,
          });
          setData(null);
          return;
        }

        const payload = json as DriverRoutePayload;
        setData(payload);
        setErrorState(null);

        // Se todas já estiverem finalizadas, mostra aba "Todas" automaticamente na carga inicial
        if (isInitial && payload.progress.pending === 0 && payload.progress.total > 0) {
          setFilter("all");
        }
      } catch {
        if (isInitial) {
          setErrorState({
            message: "Erro de conexão. Verifique sua internet e tente novamente.",
          });
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [token]
  );

  useEffect(() => {
    loadRoute(true);
  }, [loadRoute]);

  // Atualização periódica suave a cada 30s (e quando voltar para a aba do navegador)
  useEffect(() => {
    const interval = setInterval(() => {
      loadRoute(false);
    }, 30000);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        loadRoute(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [loadRoute]);

  const filteredStops = useMemo(() => {
    if (!data) return [];
    if (filter === "pending") {
      return data.stops.filter(
        (s) => s.service.status !== "completed" && s.service.status !== "cancelled"
      );
    }
    if (filter === "done") {
      return data.stops.filter(
        (s) => s.service.status === "completed" || s.service.status === "cancelled"
      );
    }
    return data.stops;
  }, [data, filter]);

  if (isLoading) {
    return (
      <div className="min-h-dvh bg-slate-50 flex flex-col items-center justify-center p-6 gap-3 text-gray-600">
        <Loader2 className="w-10 h-10 animate-spin text-primary" />
        <p className="text-base font-medium">Carregando rota...</p>
      </div>
    );
  }

  if (errorState || !data) {
    return (
      <div className="min-h-dvh bg-slate-50 flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-md border border-gray-100 p-6 text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-bold text-gray-900">Acesso indisponível</h1>
          <p className="text-sm text-gray-600">
            {errorState?.message || "Link inválido, expirado ou revogado."}
          </p>
          <div className="pt-2 space-y-2">
            <Button asChild className="w-full h-12 rounded-xl gap-2">
              <Link to="/acesso">
                <KeyRound className="w-4 h-4" />
                Digitar outro código
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full h-11 rounded-xl"
              onClick={() => loadRoute(true)}
            >
              Tentar novamente
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const allCompleted = data.progress.total > 0 && data.progress.pending === 0;

  return (
    <div className="min-h-dvh bg-slate-100 pb-10">
      <DriverRouteHeader
        data={data}
        filter={filter}
        onFilterChange={setFilter}
        onRefresh={() => loadRoute(false)}
        isRefreshing={isRefreshing}
      />

      <main className="max-w-xl mx-auto px-4 pt-4 space-y-3">
        {allCompleted && (
          <div className="bg-green-600 text-white rounded-2xl p-4 shadow-sm flex items-center gap-3">
            <CheckCircle2 className="w-8 h-8 shrink-0" />
            <div>
              <h2 className="font-bold text-base">Rota concluída!</h2>
              <p className="text-xs text-green-50">
                Todas as {data.progress.total} paradas foram finalizadas e sincronizadas com a central.
              </p>
            </div>
          </div>
        )}

        {filteredStops.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center text-gray-500 border border-gray-200 space-y-3">
            <p className="text-sm">
              {filter === "pending"
                ? "Nenhuma parada pendente restante nesta rota."
                : "Nenhuma parada encontrada neste filtro."}
            </p>
            {filter !== "all" && (
              <Button variant="outline" size="sm" onClick={() => setFilter("all")}>
                Ver todas as paradas ({data.progress.total})
              </Button>
            )}
          </div>
        ) : (
          filteredStops.map((stop) => (
            <DriverServiceItem
              key={stop.id}
              token={data.token}
              stop={stop}
              paymentMethods={data.payment_methods}
              failureReasons={data.failure_reasons}
              onUpdated={() => loadRoute(false)}
            />
          ))
        )}
      </main>
    </div>
  );
};

export default DriverRouteView;
