-- =============================================================================
-- Migration: Acesso temporário às rotas via QR Code e Código Alfanumérico
-- Execute este script no banco PostgreSQL do VPS:
--   Via SSH: psql -U postgres -d postgres -f qr_code_route_access.sql
--   Ou cole no SQL Editor do Supabase Studio (https://supabase.mgbase.com.br)
-- =============================================================================

-- 1. Tabela de tokens temporários por rota (validade padrão: 12 horas)
CREATE TABLE IF NOT EXISTS public.route_tokens (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id         UUID NOT NULL REFERENCES public.routes(id) ON DELETE CASCADE,
  token            TEXT NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  access_code      TEXT NOT NULL UNIQUE,
  expires_at       TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '12 hours'),
  revoked          BOOLEAN NOT NULL DEFAULT false,
  revoked_at       TIMESTAMPTZ,
  last_accessed_at TIMESTAMPTZ,
  created_by       UUID,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_route_tokens_token_active
  ON public.route_tokens (token)
  WHERE revoked = false;

CREATE INDEX IF NOT EXISTS idx_route_tokens_access_code_active
  ON public.route_tokens (access_code)
  WHERE revoked = false;

CREATE INDEX IF NOT EXISTS idx_route_tokens_route_id
  ON public.route_tokens (route_id, created_at DESC);

ALTER TABLE public.route_tokens ENABLE ROW LEVEL SECURITY;

-- 2. Tabela de fotos comprovantes enviadas pelos entregadores
CREATE TABLE IF NOT EXISTS public.route_proof_photos (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id    UUID NOT NULL REFERENCES public.routes(id) ON DELETE CASCADE,
  service_id  UUID NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  mime_type   TEXT NOT NULL DEFAULT 'image/jpeg',
  data_base64 TEXT NOT NULL,
  size_bytes  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_route_proof_photos_service
  ON public.route_proof_photos (service_id, created_at DESC);

ALTER TABLE public.route_proof_photos ENABLE ROW LEVEL SECURITY;

-- 3. Tabela de histórico de ações e acessos da rota via QR Code / Código
CREATE TABLE IF NOT EXISTS public.route_activity_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id   UUID NOT NULL REFERENCES public.routes(id) ON DELETE CASCADE,
  token_id   UUID REFERENCES public.route_tokens(id) ON DELETE SET NULL,
  service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
  action     TEXT NOT NULL,
  details    JSONB,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_route_activity_logs_route
  ON public.route_activity_logs (route_id, created_at DESC);

ALTER TABLE public.route_activity_logs ENABLE ROW LEVEL SECURITY;

-- 4. Campos opcionais de URL de foto nos checklists e falhas existentes
ALTER TABLE public.service_checklists
  ADD COLUMN IF NOT EXISTS photo_url TEXT;

ALTER TABLE public.service_failures
  ADD COLUMN IF NOT EXISTS photo_url TEXT;

-- 5. Garantir permissões explícitas para service_role e recarregar cache do PostgREST
GRANT ALL ON TABLE public.route_tokens TO service_role;
GRANT ALL ON TABLE public.route_proof_photos TO service_role;
GRANT ALL ON TABLE public.route_activity_logs TO service_role;

NOTIFY pgrst, 'reload schema';
