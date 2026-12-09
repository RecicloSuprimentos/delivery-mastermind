-- =============================================================================
-- Migration: Apelido / Identificação complementar do entregador na rota
-- Execute no SQL Editor do Supabase Studio (https://supabase.mgbase.com.br)
-- =============================================================================

ALTER TABLE public.routes
  ADD COLUMN IF NOT EXISTS agent_alias TEXT;

COMMENT ON COLUMN public.routes.agent_alias IS
  'Apelido/identificação complementar do entregador nesta rota (ex: nome e telefone do motorista Lalamove)';

-- Recarrega o schema cache do PostgREST para expor a nova coluna imediatamente
NOTIFY pgrst, 'reload schema';
