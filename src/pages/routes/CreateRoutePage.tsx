import { useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { RouteForm, type RouteSaveMeta } from "@/components/routes/RouteForm";
import { useRouteQuery } from "@/hooks/routes/useRouteQuery";
import { useRouteMutations } from "@/hooks/routes/useRouteMutations";
import { useRealtimeServices } from "@/hooks/useRealtimeServices";
import { useToast } from "@/components/ui/use-toast";
import { invalidateRouteAndServiceQueries } from "@/utils/routeQueryInvalidation";
import type { Database } from "@/integrations/supabase/types";
import type { Service } from "@/types/routes";

type RouteInsert = Database["public"]["Tables"]["routes"]["Insert"];

const CreateRoutePage = () => {
  const [searchParams] = useSearchParams();
  const routeId = searchParams.get("id") || undefined;
  const mode = searchParams.get("mode");
  const queryClient = useQueryClient();
  const { route, isLoading, isFetching, isFetchedAfterMount, refetch } = useRouteQuery(routeId);
  const { saveRoute } = useRouteMutations(routeId);
  const { toast } = useToast();
  const navigate = useNavigate();

  useRealtimeServices();

  const handleSave = async (
    routeData: RouteInsert,
    stops: Service[],
    meta?: RouteSaveMeta
  ) => {
    try {
      await saveRoute.mutateAsync({
        routeData,
        stops: stops.map((stop) => ({ service_id: stop.id })),
        expectedUpdatedAt: meta?.expectedUpdatedAt,
      });

      toast({
        title: "Sucesso",
        description: "Rota salva com sucesso",
      });

      navigate("/routes");
    } catch (error) {
      console.error("Erro ao salvar rota:", error);
      const errObj = error as { code?: string; message?: string };
      const msg = String(errObj?.message || "");
      const isAvailabilityError =
        msg.includes("SERVICE_UNAVAILABLE") ||
        msg.includes("ROUTE_CONFLICT") ||
        errObj?.code === "40001";

      toast({
        title: isAvailabilityError ? "Dados desatualizados" : "Erro",
        description: isAvailabilityError
          ? "Um ou mais serviços escolhidos foram alterados, cancelados ou atribuídos a outra rota. A lista foi atualizada."
          : "Erro ao salvar a rota. Por favor, tente novamente.",
        variant: "destructive",
      });

      if (isAvailabilityError) {
        await invalidateRouteAndServiceQueries(queryClient, { routeId });
        if (routeId) {
          await refetch();
        }
      }
    }
  };

  const isViewMode = mode === "view";

  if (routeId && (isLoading || !route || !isFetchedAfterMount)) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm">Carregando dados atualizados da rota...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background px-8">
      <RouteForm
        key={routeId || "new"}
        onSave={handleSave}
        isLoading={saveRoute.isPending}
        routeId={routeId}
        initialData={route}
        isViewMode={isViewMode}
        onRefreshRoute={routeId ? refetch : undefined}
        isRefreshingRoute={isFetching}
      />
    </div>
  );
};

export default CreateRoutePage;
