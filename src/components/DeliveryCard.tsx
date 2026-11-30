import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { useToast } from "@/hooks/use-toast";
import type { CompletionTemplate } from "@/types/driver";
import {
  isTemplateActionCompatible,
  parseCompletionTemplate,
  sanitizeCompletionTemplate,
} from "@/utils/completionTemplate";
import { validateServiceForm } from "@/utils/serviceValidation";
import AddressFields from "./AddressFields";
import { CompletionTemplateSelector } from "./CompletionTemplateSelector";
import CustomerInfoFields from "./CustomerInfoFields";
import ServiceCardHeader from "./ServiceCardHeader";
import ServiceFormActions from "./ServiceFormActions";
import ServiceTypeSelector from "./ServiceTypeSelector";

interface Location {
  lat: number;
  lng: number;
}

interface DeliveryCardProps {
  onSuccess?: () => void;
  onClose?: () => void;
}

const DeliveryCard = ({ onSuccess, onClose }: DeliveryCardProps) => {
  const [serviceId, setServiceId] = useState("");
  const [address, setAddress] = useState("");
  const [location, setLocation] = useState<Location | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [complement, setComplement] = useState("");
  const [timeWindow, setTimeWindow] = useState("");
  const [observations, setObservations] = useState("");
  const [serviceType, setServiceType] = useState<"coleta" | "entrega" | null>(null);
  const [completionTemplate, setCompletionTemplate] = useState<CompletionTemplate | null>(null);
  const [hadInitialTemplate, setHadInitialTemplate] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { toast } = useToast();
  const navigate = useNavigate();
  const { id } = useParams();
  const queryClient = useQueryClient();

  useEffect(() => {
    const fetchService = async () => {
      if (!id) return;

      const { data, error } = await supabase
        .from("services")
        .select("*")
        .eq("id", id)
        .single();

      if (error) {
        toast({
          title: "Erro",
          description: "Erro ao carregar serviço",
          variant: "destructive",
        });
        return;
      }

      if (data) {
        setServiceId(data.service_id);
        setAddress(data.address);
        setLocation(
          data.latitude && data.longitude
            ? { lat: data.latitude, lng: data.longitude }
            : null
        );
        setCustomerName(data.customer_name);
        setPhone(data.phone);
        setEmail(data.email || "");
        setComplement(data.complement || "");
        setTimeWindow(data.time_window || "");
        setObservations(data.observations || "");
        setServiceType(data.type);
        const parsedTemplate = parseCompletionTemplate(data.completion_template);
        setCompletionTemplate(parsedTemplate);
        setHadInitialTemplate(!!parsedTemplate);
      }
    };

    fetchService();
  }, [id, toast]);

  const handleServiceTypeChange = (nextType: "coleta" | "entrega") => {
    setServiceType(nextType);
    if (
      completionTemplate &&
      !isTemplateActionCompatible(completionTemplate.action, nextType)
    ) {
      setCompletionTemplate(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!serviceType) {
      toast({
        title: "Erro",
        description: "Selecione o tipo de serviço",
        variant: "destructive",
      });
      return;
    }

    const validationError = validateServiceForm(
      serviceType,
      location,
      customerName,
      phone,
      address
    );
    if (validationError) {
      toast({
        title: "Erro",
        description: validationError,
        variant: "destructive",
      });
      return;
    }

    if (
      completionTemplate?.action === "entrega_receber" &&
      !completionTemplate.payment_method_id
    ) {
      toast({
        title: "Erro",
        description:
          "Selecione a forma de pagamento sugerida para Entrega e Receber.",
        variant: "destructive",
      });
      return;
    }

    if (
      completionTemplate?.action === "recolher_itens" &&
      !completionTemplate.collected_items?.trim()
    ) {
      toast({
        title: "Erro",
        description: "Descreva os itens a coletar para a ação Recolher Itens.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const generatedServiceId =
        serviceId || Math.random().toString(36).substring(2, 8).toUpperCase();

      const sanitizedTemplate = sanitizeCompletionTemplate(
        completionTemplate,
        serviceType
      );

      const serviceData: Record<string, unknown> = {
        type: serviceType,
        service_id: generatedServiceId,
        customer_name: customerName.trim(),
        phone,
        email,
        address,
        complement: complement.trim(),
        time_window: timeWindow,
        observations: observations.trim(),
        latitude: location?.lat,
        longitude: location?.lng,
      };

      if (sanitizedTemplate || (id && hadInitialTemplate)) {
        serviceData.completion_template = sanitizedTemplate as unknown as Json;
      }

      if (!id) {
        serviceData.status = "not-assigned";
      }

      const { error } = id
        ? await supabase.from("services").update(serviceData).eq("id", id)
        : await supabase.from("services").insert([serviceData as never]);

      if (error) {
        console.error("Error saving service:", error);
        throw error;
      }

      await queryClient.invalidateQueries({ queryKey: ["services"] });
      await queryClient.invalidateQueries({ queryKey: ["services-kanban"] });

      toast({
        title: "Sucesso",
        description: id
          ? "Serviço atualizado com sucesso!"
          : "Serviço criado com sucesso!",
      });

      if (onSuccess) {
        onSuccess();
      } else {
        navigate("/");
      }
    } catch (error: unknown) {
      console.error("Error saving service:", error);
      const errObj = error as { code?: string; message?: string };

      let errorMessage =
        "Erro ao salvar serviço. Verifique se todos os campos estão preenchidos corretamente.";

      if (errObj?.code === "23505") {
        const failedId = serviceId || "gerado automaticamente";
        errorMessage = `O código de serviço "${failedId}" já existe cadastrado na sua tabela de serviços!`;
      } else if (
        errObj?.code === "PGRST204" ||
        String(errObj?.message || "").includes("completion_template")
      ) {
        errorMessage =
          "Coluna completion_template não encontrada no banco. Execute o script supabase/completion_template_migration.sql no Supabase Studio.";
      }

      toast({
        title: "Erro ao salvar serviço",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="w-full max-w-4xl mx-auto bg-white border-0 shadow-2xl rounded-xl">
      <ServiceCardHeader
        onClose={onClose}
        isEditing={!!id}
        serviceType={serviceType}
        serviceId={serviceId}
      />

      <form onSubmit={handleSubmit}>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Coluna Esquerda: O quê, Quem e Onde */}
            <div className="lg:col-span-7 space-y-4">
              <ServiceTypeSelector
                value={serviceType}
                onChange={handleServiceTypeChange}
              />

              <CustomerInfoFields
                customerName={customerName}
                onCustomerNameChange={setCustomerName}
                phone={phone}
                onPhoneChange={setPhone}
                email={email}
                onEmailChange={setEmail}
              />

              <AddressFields
                address={address}
                onAddressChange={setAddress}
                location={location}
                onLocationSelect={setLocation}
                complement={complement}
                onComplementChange={setComplement}
                timeWindow={timeWindow}
                onTimeWindowChange={setTimeWindow}
              />
            </div>

            {/* Coluna Direita: Como concluir & Observações */}
            <div className="lg:col-span-5 space-y-4">
              <CompletionTemplateSelector
                serviceType={serviceType}
                value={completionTemplate}
                onChange={setCompletionTemplate}
              />

              <div className="rounded-xl bg-vibe-bg/80 border border-slate-200/80 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <FileText className="h-3.5 w-3.5 text-vibe-purple" />
                  <span>5. Observações para a Rota</span>
                </div>
                <Textarea
                  value={observations}
                  onChange={(e) => setObservations(e.target.value)}
                  placeholder="Ex: Procurar João na portaria, interfone 302..."
                  rows={3}
                  className="bg-white border-slate-200 resize-none focus-visible:ring-vibe-blue"
                />
              </div>
            </div>
          </div>
        </CardContent>

        <ServiceFormActions
          onClose={onClose}
          isEditing={!!id}
          isSubmitting={isSubmitting}
          serviceType={serviceType}
        />
      </form>
    </Card>
  );
};

export default DeliveryCard;
