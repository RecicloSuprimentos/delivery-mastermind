/**
 * Formata o nome do agente combinando o nome oficial com o apelido/identificação da rota.
 * Exemplo: "Lalamove" + "Ruan Alves 3199679-2539" -> "Lalamove (Ruan Alves 3199679-2539)".
 */
export function formatAgentDisplay(
  name?: string | null,
  alias?: string | null
): string {
  const cleanName = name?.trim();
  const cleanAlias = alias?.trim();

  if (!cleanName) return "Não atribuído";
  return cleanAlias ? `${cleanName} (${cleanAlias})` : cleanName;
}
