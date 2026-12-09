import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Agent {
  id: string;
  name: string;
  email: string;
}

interface AgentSelectProps {
  agents?: Agent[];
  value?: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  agentAlias?: string;
  onAgentAliasChange?: (value: string) => void;
  aliasDisabled?: boolean;
}

export const AgentSelect = ({
  agents,
  value,
  onChange,
  disabled,
  agentAlias = "",
  onAgentAliasChange,
  aliasDisabled,
}: AgentSelectProps) => {
  const selectedAgentName = agents?.find((a) => a.id === value)?.name || "";
  const isThirdParty = selectedAgentName.toLowerCase().includes("lalamove");

  return (
    <div className="space-y-2">
      <div>
        <Label>Agente Responsável</Label>
        <Select value={value} onValueChange={onChange} disabled={disabled}>
          <SelectTrigger className="bg-white">
            <SelectValue placeholder="Selecione um agente" />
          </SelectTrigger>
          <SelectContent className="bg-white">
            {agents?.map((agent) => (
              <SelectItem key={agent.id} value={agent.id}>
                {agent.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {onAgentAliasChange && (
        <div>
          <Label htmlFor="route-agent-alias" className="text-xs text-gray-600">
            Apelido / Identificação do Entregador (opcional)
          </Label>
          <Input
            id="route-agent-alias"
            value={agentAlias}
            onChange={(e) => onAgentAliasChange(e.target.value)}
            placeholder={
              isThirdParty
                ? "Ex: Ruan Alves 3199679-2539"
                : "Ex: Motorista parceiro / observação"
            }
            disabled={aliasDisabled}
            className="bg-white h-9 text-sm mt-1"
          />
        </div>
      )}
    </div>
  );
};
