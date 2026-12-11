import { useNavigate, useParams } from "react-router-dom";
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

const getRouteSaveErrorDescription = (error: unknown, fallback: string): { title: string; description: string; isConflict: boolean } => {
  const errObj = error as { code?: string; message?: string };
  const message = String(errObj?.message || "");

  if (message.includes("ROUTE_CONFLICT") || errObj?.code === "40001") {
    return {
      title: "Conflito de edição",
      description:
        "Esta rota ou uma das paradas foi alterada no servidor enquanto você editava. Clique em 'Recarregar dados atuais' antes de salvar novamente.",
      isConflict: true,
    };
  }

  if (message.includes("SERVICE_UNAVAILABLE")) {
    return {
      title: "Serviço indisponível",
      description:
        "Um ou mais serviços selecionados foram cancelados ou alocados em outra rota. A lista será atualizada.",
      isConflict: true,
    };
  }

  if (message.includes("ROUTE_LOCKED")) {
    return {
      title: "Rota bloqueada",
      description: "Esta rota já foi finalizada ou cancelada e não pode ser alterada.",
      isConflict: true,
    };
  }

  return {
    title: "Erro",
    description: fallback,
    isConflict: false,
  };
};

const EditRoutePage = () => {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { route, isLoading, isFetching, isFetchedAfterMount, refetch } = useRouteQuery(id);
  const { saveRoute } = useRouteMutations(id);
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
        description: "Rota atualizada com sucesso",
      });

      navigate("/routes");
    } catch (error) {
      console.error("Erro ao atualizar rota:", error);
      const parsed = getRouteSaveErrorDescription(
        error,
        "Erro ao atualizar a rota. Por favor, tente novamente."
      );
      toast({
        title: parsed.title,
        description: parsed.description,
        variant: "destructive",
      });
      if (parsed.isConflict) {
        await invalidateRouteAndServiceQueries(queryClient, { routeId: id });
        await refetch();
      }
    }
  };

  if (isLoading || (!!id && (!route || !isFetchedAfterMount))) {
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
        key={id || "edit"}
        onSave={handleSave}
        isLoading={saveRoute.isPending}
        routeId={id}
        initialData={route}
        onRefreshRoute={refetch}
        isRefreshingRoute={isFetching}
      />
    </div>
  );
};

export default EditRoutePage;
