import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { startOfDay, startOfWeek, startOfMonth, subDays, format } from "date-fns";

export type Period = "today" | "week" | "month";

export const useDashboardStats = (period: Period) => {
  return useQuery({
    queryKey: ["dashboard-stats", period],
    queryFn: async () => {
      const now = new Date();
      let startDate: Date;

      switch (period) {
        case "today":
          startDate = startOfDay(now);
          break;
        case "week":
          startDate = startOfWeek(now, { weekStartsOn: 1 });
          break;
        case "month":
          startDate = startOfMonth(now);
          break;
      }

      const startDateStr = startDate.toISOString();
      const sevenDaysAgo = subDays(startOfDay(now), 6).toISOString();

      const [
        { data: createdServices, error: servicesErr },
        { data: activeQueueServices, error: queueErr },
        { data: completedServices, error: agentErr },
        { data: cancelledServices, error: cancelErr },
        { data: last7DaysServices, error: chartErr },
        { data: lalaOrders, error: lalaErr },
      ] = await Promise.all([
        // 1. Serviços criados no período
        supabase
          .from("services")
          .select("id, created_at")
          .gte("created_at", startDateStr),

        // 2. Fila operacional ativa real (independente do dia em que foi criada)
        supabase
          .from("services")
          .select("status")
          .in("status", ["not-assigned", "assigned", "accepted", "in-transit", "arrived"]),

        // 3. Serviços concluídos no período e seus agentes
        supabase
          .from("services")
          .select(`
            id,
            agent_id,
            agent:system_users(id, name)
          `)
          .eq("status", "completed")
          .gte("completed_at", startDateStr),

        // 4. Serviços cancelados / ocorrências no período (pela data da atualização/ocorrência)
        supabase
          .from("services")
          .select("id")
          .eq("status", "cancelled")
          .gte("updated_at", startDateStr),

        // 5. Volume de criação dos últimos 7 dias
        supabase
          .from("services")
          .select("created_at")
          .gte("created_at", sevenDaysAgo),

        // 6. Custos Lalamove no período
        (supabase as unknown as {
          from: (t: string) => {
            select: (cols: string) => {
              gte: (col: string, val: string) => Promise<{ data: Array<{ total_price?: number }> | null; error: { message: string } | null }>;
            };
          };
        })
          .from("lalamove_orders")
          .select("total_price")
          .gte("created_at", startDateStr),
      ]);

      if (servicesErr) console.warn("[Dashboard] Erro criados:", servicesErr.message);
      if (queueErr) console.warn("[Dashboard] Erro fila ativa:", queueErr.message);
      if (agentErr) console.warn("[Dashboard] Erro concluídos:", agentErr.message);
      if (cancelErr) console.warn("[Dashboard] Erro cancelados:", cancelErr.message);
      if (chartErr) console.warn("[Dashboard] Erro gráfico:", chartErr.message);
      if (lalaErr) console.warn("[Dashboard] lalamove_orders:", lalaErr.message);

      // Gráfico 7 dias
      const volumeData = Array.from({ length: 7 }).map((_, i) => {
        const d = subDays(startOfDay(now), 6 - i);
        return {
          date: format(d, "dd/MM"),
          dateStr: d.toISOString().split("T")[0],
          count: 0,
        };
      });

      last7DaysServices?.forEach((s) => {
        if (!s.created_at) return;
        const dateStr = s.created_at.split("T")[0];
        const dayItem = volumeData.find((d) => d.dateStr === dateStr);
        if (dayItem) dayItem.count++;
      });

      const totalLalamoveCost = (lalaOrders || []).reduce((acc, order) => {
        return acc + (order.total_price ? Number(order.total_price) : 0);
      }, 0);

      // Desempenho por agente baseado nos concluídos no período
      const agentCounts: Record<string, number> = {};
      completedServices?.forEach((s) => {
        const agent = s.agent as unknown as { name?: string } | null;
        const agentName = agent?.name || "Não Atribuído";
        agentCounts[agentName] = (agentCounts[agentName] || 0) + 1;
      });

      const topAgents = Object.entries(agentCounts)
        .map(([name, deliveries]) => ({ name, deliveries }))
        .sort((a, b) => b.deliveries - a.deliveries)
        .slice(0, 5);

      const inTransitCount =
        activeQueueServices?.filter((s) =>
          ["assigned", "accepted", "in-transit", "arrived"].includes(s.status || "")
        ).length || 0;
      const pendingCount =
        activeQueueServices?.filter((s) => s.status === "not-assigned").length || 0;

      return {
        cards: {
          total: createdServices?.length || 0,
          completed: completedServices?.length || 0,
          inTransit: inTransitCount,
          pending: pendingCount,
          cancelled: cancelledServices?.length || 0,
        },
        chartData: volumeData,
        lalamove: {
          totalCost: totalLalamoveCost,
          orderCount: lalaOrders?.length || 0,
        },
        topAgents,
      };
    },
    staleTime: 5 * 60 * 1000,
  });
};
