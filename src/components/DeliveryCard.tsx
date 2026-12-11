import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { useToast } from "@/hooks/use-toast";
import type { CompletionTemplate, PaymentMethodOption } from "@/types/driver";
import {
  buildObservationPrefix,
  isTemplateActionCompatible,
  parseCompletionTemplate,
  sanitizeCompletionTemplate,
  syncObservationsWithPrefix,
} from "@/utils/completionTemplate";
import { validateServiceForm } from "@/utils/serviceValidation";
import { invalidateRouteAndServiceQueries } from "@/utils/routeQueryInvalidation";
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

  const autoPrefixRef = useRef<string | null>(null);
  const editPrefixInitializedRef = useRef(false);

  const { toast } = useToast();
  const navigate = useNavigate();
  const { id } = useParams();
  const queryClient = useQueryClient();

  const { data: paymentMethods = [] } = useQuery({
    queryKey: ["activePaymentMethods"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payment_methods")
        .select("id, name")
        .eq("is_active", true)
        .order("name");

      if (error) {
        console.error("Erro ao carregar formas de pagamento:", error);
        return [] as PaymentMethodOption[];
      }
      return (data || []) as PaymentMethodOption[];
    },
  });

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
        const parsedTemplate = parseCompletionTemplate(data.completion_template);
        let initialObs = data.observations || "";
        const legacyPaymentNote = parsedTemplate?.payment_note?.trim();
        if (legacyPaymentNote && !initialObs.includes(legacyPaymentNote)) {
          initialObs = initialObs
            ? `${initialObs}\n${legacyPaymentNote}`
            : legacyPaymentNote;
        }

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
        setObservations(initialObs);
        setServiceType(data.type);
        setCompletionTemplate(parsedTemplate);
        setHadInitialTemplate(!!parsedTemplate);
        editPrefixInitializedRef.current = false;
      }
    };

    fetchService();
  }, [id, toast]);

  // Ao abrir serviço existente para edição, reconhece o prefixo automático já presente no topo
  useEffect(() => {
    if (!id || editPrefixInitializedRef.current || !completionTemplate) return;

    const needsPaymentLookup =
      completionTemplate.action === "entrega_receber" ||
      (completionTemplate.action === "troca" && !!completionTemplate.payment_method_id);

    if (needsPaymentLookup && paymentMethods.length === 0) return;

    const expectedPrefix = buildObservationPrefix(completionTemplate, paymentMethods);
    if (
      expectedPrefix &&
      (observations === expectedPrefix || observations.startsWith(`${expectedPrefix}\n`))
    ) {
      autoPrefixRef.current = expectedPrefix;
    }
    editPrefixInitializedRef.current = true;
  }, [id, completionTemplate, paymentMethods, observations]);

  const applyTemplateChange = (nextTemplate: CompletionTemplate | null) => {
    const prevPrefix = autoPrefixRef.current;
    const nextPrefix = buildObservationPrefix(nextTemplate, paymentMethods);
    autoPrefixRef.current = nextPrefix;
    setCompletionTemplate(nextTemplate);
    setObservations((currentObs) =>
      syncObservationsWithPrefix(currentObs, prevPrefix, nextPrefix)
    );
  };

  const handleServiceTypeChange = (nextType: "coleta" | "entrega") => {
    setServiceType(nextType);
    if (
      completionTemplate &&
      !isTemplateActionCompatible(completionTemplate.action, nextType)
    ) {
      applyTemplateChange(null);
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

      await invalidateRouteAndServiceQueries(queryClient, { includeAgentsData: true });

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
    <div className="w-full max-w-4xl mx-auto bg-white border border-[#D0D4E4] rounded-lg overflow-hidden">
      <ServiceCardHeader
        onClose={onClose}
        isEditing={!!id}
        serviceId={serviceId}
      />

      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Coluna principal (branca) */}
          <div className="lg:col-span-7 p-6 space-y-4 bg-white">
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

          {/* Painel lateral Vibe (#F6F7FB) */}
          <div className="lg:col-span-5 p-6 space-y-4 bg-[#F6F7FB] border-t lg:border-t-0 lg:border-l border-[#E6E9EF]">
            <CompletionTemplateSelector
              serviceType={serviceType}
              value={completionTemplate}
              onChange={applyTemplateChange}
              paymentMethods={paymentMethods}
            />

            <div className="space-y-1.5 pt-3 border-t border-[#E6E9EF]">
              <label className="block text-[13px] font-medium text-[#323338]">
                Observações
              </label>
              <Textarea
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                placeholder="Gerado automaticamente pela ação acima. Adicione detalhes extras se precisar..."
                rows={4}
                className="rounded-[4px] border-[#C3C6D4] bg-white text-[#323338] placeholder:text-[#676879]/70 resize-none focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:border-[#0073EA]"
              />
            </div>
          </div>
        </div>

        <ServiceFormActions
          onClose={onClose}
          isEditing={!!id}
          isSubmitting={isSubmitting}
        />
      </form>
    </div>
  );
};

export default DeliveryCard;
