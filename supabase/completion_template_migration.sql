-- =============================================================================
-- Migration: Modelo de Conclusão de Serviço (Completion Template)
-- Execute este script no SQL Editor do Supabase Studio (https://supabase.mgbase.com.br)
-- =============================================================================

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS completion_template JSONB;

COMMENT ON COLUMN public.services.completion_template IS
  'Pré-configuração da ação de conclusão para o agente em rota (somente_entregar, troca, entrega_receber, recolher_itens)';

-- Garantir que o cache de schema do PostgREST enxergue a nova coluna imediatamente
NOTIFY pgrst, 'reload schema';
