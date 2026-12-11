import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface RouteFormHeaderProps {
  onSave: (e: React.FormEvent) => void;
  isLoading: boolean;
  routeId?: string;
  isViewMode?: boolean;
  isDirty?: boolean;
}

export const RouteFormHeader = ({
  onSave,
  isLoading,
  routeId,
  isViewMode,
  isDirty = false,
}: RouteFormHeaderProps) => {
  const navigate = useNavigate();

  const backButton = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={isDirty && !isViewMode ? undefined : () => navigate("/routes")}
      aria-label="Voltar para rotas"
    >
      <ArrowLeft className="h-4 w-4" />
    </Button>
  );

  return (
    <div className="fixed top-0 left-0 right-0 z-50 bg-white">
      <div className="flex items-center justify-between p-4 border-b">
        <div className="flex items-center gap-3">
          {isDirty && !isViewMode ? (
            <AlertDialog>
              <AlertDialogTrigger asChild>{backButton}</AlertDialogTrigger>
              <AlertDialogContent className="bg-white">
                <AlertDialogHeader>
                  <AlertDialogTitle>Descartar alterações não salvas?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Você fez alterações nesta rota (como edição de campos ou adição/remoção de paradas) que ainda não foram gravadas no banco. Se voltar agora, essas mudanças serão descartadas.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Continuar editando</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => navigate("/routes")}
                    className="bg-red-600 hover:bg-red-700 text-white"
                  >
                    Descartar e voltar
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : (
            backButton
          )}
          <h1 className="text-xl font-semibold">
            {routeId ? (isViewMode ? "Visualizar Rota" : "Editar Rota") : "Nova Rota"}
          </h1>
          {isDirty && !isViewMode && (
            <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-200">
              Alterações não salvas
            </span>
          )}
        </div>
        {!isViewMode && (
          <Button type="button" onClick={onSave} disabled={isLoading}>
            {isLoading ? "Salvando..." : "Salvar"}
          </Button>
        )}
      </div>
    </div>
  );
};
