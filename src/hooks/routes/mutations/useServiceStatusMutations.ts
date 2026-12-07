import { supabase } from "@/integrations/supabase/client";
import type { ValidStatus } from "@/types/services";

export const useServiceStatusMutations = () => {
  const updateServicesStatus = async (
    serviceIds: string[],
    status: ValidStatus,
    agentId?: string | null
  ) => {
    if (serviceIds.length === 0) return;

    const patch: { status: ValidStatus; agent_id?: string | null } = { status };
    if (status === "not-assigned") {
      patch.agent_id = null;
    } else if (agentId !== undefined) {
      patch.agent_id = agentId;
    }

    const { error } = await supabase
      .from("services")
      .update(patch)
      .in("id", serviceIds);

    if (error) throw error;
  };

  const updateServicesAgent = async (
    serviceIds: string[],
    agentId: string | null
  ) => {
    if (serviceIds.length === 0) return;

    const { error } = await supabase
      .from("services")
      .update({ agent_id: agentId })
      .in("id", serviceIds);

    if (error) throw error;
  };

  return {
    updateServicesStatus,
    updateServicesAgent,
  };
};
