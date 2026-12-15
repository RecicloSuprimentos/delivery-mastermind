const crypto = require('crypto');
const { summarizeRouteServicesProgress } = require('./routeProgress');

const TOKEN_TTL_HOURS = 12;
const ACCESS_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Sem I, O, 0, 1
const ACCESS_CODE_LENGTH = 6;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5MB
const STANDARD_ONSITE_PAYMENTS = new Set(['dinheiro', 'cartao credito', 'cartao debito']);

function normalizePaymentLabel(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function isCardPaymentName(name) {
  return normalizePaymentLabel(name).includes('cartao');
}

function isStandardOnsitePayment(name) {
  return STANDARD_ONSITE_PAYMENTS.has(normalizePaymentLabel(name));
}

function formatAgentDisplay(name, alias) {
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanAlias = typeof alias === 'string' ? alias.trim() : '';
  if (!cleanName) return null;
  return cleanAlias ? `${cleanName} (${cleanAlias})` : cleanName;
}

function generateAccessCode() {
  let code = '';
  const bytes = crypto.randomBytes(ACCESS_CODE_LENGTH);
  for (let i = 0; i < ACCESS_CODE_LENGTH; i++) {
    code += ACCESS_CODE_CHARS[bytes[i] % ACCESS_CODE_CHARS.length];
  }
  return code;
}

function normalizeAccessCode(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length > 0) {
    return xff.split(',')[0].trim();
  }
  return req.headers['x-real-ip'] || req.socket?.remoteAddress || null;
}

function getPublicOrigin(req) {
  if (process.env.PUBLIC_APP_URL) {
    return process.env.PUBLIC_APP_URL.replace(/\/+$/, '');
  }
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'roterizador.mgbase.com.br');
  if (host.includes('localhost:3001') || host.includes('127.0.0.1:3001') || host.includes('crm-receiver')) {
    return 'https://roterizador.mgbase.com.br';
  }
  const isLocal = host.includes('localhost') || host.includes('127.0.0.1');
  const proto = isLocal ? 'http' : 'https';
  return `${proto}://${host}`;
}

function sendJson(res, status, data, corsHeaders) {
  res.writeHead(status, corsHeaders);
  res.end(JSON.stringify(data));
}

function isMissingTableError(err) {
  return err && (err.code === '42P01' || String(err.message || '').includes('does not exist'));
}

const POSTGREST_CHUNK_SIZE = 60;
const POSTGREST_PAGE_SIZE = 1000;

/**
 * Executa consultas `.in(...)` em lotes pequenos para evitar estouro de URI no
 * PostgREST e pagina automaticamente quando o resultado pode atingir 1000 linhas.
 */
async function fetchInChunks(items, runQuery, { chunkSize = POSTGREST_CHUNK_SIZE, paginate = false, tolerateMissingTable = false } = {}) {
  if (!Array.isArray(items) || items.length === 0) return [];

  const uniqueItems = Array.from(new Set(items));
  const chunks = [];
  for (let i = 0; i < uniqueItems.length; i += chunkSize) {
    chunks.push(uniqueItems.slice(i, i + chunkSize));
  }

  const results = [];
  const concurrency = 4;

  for (let i = 0; i < chunks.length; i += concurrency) {
    const batch = chunks.slice(i, i + concurrency);
    const batchRows = await Promise.all(
      batch.map(async (chunk) => {
        if (!paginate) {
          const { data, error } = await runQuery(chunk);
          if (error) {
            if (tolerateMissingTable && isMissingTableError(error)) return [];
            throw error;
          }
          return data || [];
        }

        const chunkRows = [];
        let offset = 0;
        while (true) {
          const { data, error } = await runQuery(chunk, offset, offset + POSTGREST_PAGE_SIZE - 1);
          if (error) {
            if (tolerateMissingTable && isMissingTableError(error)) return [];
            throw error;
          }
          const page = data || [];
          chunkRows.push(...page);
          if (page.length < POSTGREST_PAGE_SIZE) break;
          offset += POSTGREST_PAGE_SIZE;
        }
        return chunkRows;
      })
    );

    for (const rows of batchRows) {
      results.push(...rows);
    }
  }

  return results;
}

async function verifyAdminUser(req, supabase) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { error: 'Autenticação necessária.', status: 401 };
  }
  const jwt = authHeader.slice('Bearer '.length).trim();
  if (!jwt) {
    return { error: 'Token de autenticação ausente.', status: 401 };
  }
  const { data, error } = await supabase.auth.getUser(jwt);
  if (error || !data?.user) {
    return { error: 'Sessão inválida ou expirada.', status: 401 };
  }
  return { user: data.user };
}

async function logRouteActivity(supabase, req, { route_id, token_id = null, service_id = null, action, details = null }) {
  try {
    await supabase.from('route_activity_logs').insert({
      route_id,
      token_id,
      service_id,
      action,
      details,
      ip_address: getClientIp(req),
      user_agent: String(req.headers['user-agent'] || '').slice(0, 300) || null,
    });
  } catch (err) {
    console.warn('[DRIVER_API] Falha ao gravar log de atividade:', err.message);
  }
}

async function getCompleteStopsForRoute(supabase, route) {
  const { data: routeStops, error: stopsErr } = await supabase
    .from('route_stops')
    .select('*, service:services(*)')
    .eq('route_id', route.id)
    .order('sequence_number', { ascending: true });

  if (stopsErr) throw stopsErr;

  let startService = null;
  let endService = null;

  if (route.start_location_type === 'service' && route.start_location_reference) {
    const { data } = await supabase
      .from('services')
      .select('*')
      .eq('id', route.start_location_reference)
      .maybeSingle();
    startService = data;
  }

  if (route.end_location_type === 'service' && route.end_location_reference) {
    const { data } = await supabase
      .from('services')
      .select('*')
      .eq('id', route.end_location_reference)
      .maybeSingle();
    endService = data;
  }

  const allStops = [];
  const seenServiceIds = new Set();

  if (startService) {
    seenServiceIds.add(startService.id);
    allStops.push({
      id: `start-${startService.id}`,
      route_id: route.id,
      service_id: startService.id,
      sequence_number: 1,
      estimated_arrival_time: null,
      estimated_departure_time: null,
      position_label: 'INÍCIO',
      service: startService,
    });
  }

  for (const stop of routeStops || []) {
    if (!stop.service || seenServiceIds.has(stop.service.id)) continue;
    seenServiceIds.add(stop.service.id);
    allStops.push({
      id: stop.id,
      route_id: route.id,
      service_id: stop.service.id,
      sequence_number: allStops.length + 1,
      estimated_arrival_time: stop.estimated_arrival_time,
      estimated_departure_time: stop.estimated_departure_time,
      position_label: null,
      service: stop.service,
    });
  }

  if (endService && !seenServiceIds.has(endService.id)) {
    seenServiceIds.add(endService.id);
    allStops.push({
      id: `end-${endService.id}`,
      route_id: route.id,
      service_id: endService.id,
      sequence_number: allStops.length + 1,
      estimated_arrival_time: null,
      estimated_departure_time: null,
      position_label: 'FIM',
      service: endService,
    });
  }

  const missingChecklistIds = [];
  const missingFailureIds = [];
  for (const stop of allStops) {
    const svc = stop.service;
    if (!svc) continue;
    if (svc.status === 'completed' && !svc.completion_details) {
      missingChecklistIds.push(svc.id);
    } else if (svc.status === 'cancelled' && !svc.failure_details) {
      missingFailureIds.push(svc.id);
    }
  }

  if (missingChecklistIds.length > 0 || missingFailureIds.length > 0) {
    const [{ data: checklists }, { data: failures }] = await Promise.all([
      missingChecklistIds.length > 0
        ? supabase
            .from('service_checklists')
            .select('*, payment_method:payment_methods(name)')
            .in('service_id', missingChecklistIds)
            .order('completed_at', { ascending: false })
        : Promise.resolve({ data: [] }),
      missingFailureIds.length > 0
        ? supabase
            .from('service_failures')
            .select('*, reason:service_failure_reasons(reason)')
            .in('service_id', missingFailureIds)
            .order('completed_at', { ascending: false })
        : Promise.resolve({ data: [] }),
    ]);

    const checklistMap = new Map();
    for (const c of checklists || []) {
      if (!checklistMap.has(c.service_id)) checklistMap.set(c.service_id, c);
    }

    const failureMap = new Map();
    for (const f of failures || []) {
      if (!failureMap.has(f.service_id)) failureMap.set(f.service_id, f);
    }

    for (const stop of allStops) {
      const svc = stop.service;
      const cl = checklistMap.get(svc.id);
      const fl = failureMap.get(svc.id);

      if (cl && !svc.completion_details) {
        svc.completion_details = {
          responsibleName: cl.responsible_name || undefined,
          paymentMethod: cl.payment_method?.name || undefined,
          collectedItems: cl.collected_items || undefined,
          observations: cl.observations || undefined,
          completedAt: cl.completed_at || cl.created_at || svc.completed_at || undefined,
          podPhotoUrl: cl.photo_url || undefined,
        };
      }

      if (fl && !svc.failure_details) {
        svc.failure_details = {
          reason: fl.reason?.reason || 'Não informado',
          observations: fl.observations || undefined,
          completedAt: fl.completed_at || fl.created_at || undefined,
          podPhotoUrl: fl.photo_url || undefined,
        };
      }
    }
  }

  return allStops;
}

function computeRouteProgress(stops, routeUpdatedAt) {
  const services = (stops || []).map((s) => s.service).filter(Boolean);
  return summarizeRouteServicesProgress(services, { routeUpdatedAt });
}

async function resolveActiveToken(supabase, { token, access_code }) {
  const cleanToken = typeof token === 'string' ? token.trim() : '';
  const cleanCode = normalizeAccessCode(access_code);

  if (!cleanToken && !cleanCode) {
    return { status: 400, error: 'Informe o token ou código de acesso.', code: 'MISSING_CREDENTIAL' };
  }

  let query = supabase.from('route_tokens').select('*');
  if (cleanToken) {
    query = query.eq('token', cleanToken);
  } else {
    query = query.eq('access_code', cleanCode);
  }

  const { data: records, error } = await query.order('created_at', { ascending: false }).limit(1);

  if (error) {
    if (isMissingTableError(error)) {
      return {
        status: 503,
        error: 'Tabela route_tokens não encontrada no banco. Execute a migração SQL qr_code_route_access.sql.',
        code: 'MIGRATION_PENDING',
      };
    }
    throw error;
  }

  const tokenRecord = records?.[0];
  if (!tokenRecord) {
    return { status: 404, error: 'Link ou código de acesso inválido.', code: 'TOKEN_INVALID' };
  }

  if (tokenRecord.revoked) {
    return {
      status: 403,
      error: 'O acesso a esta rota foi revogado pelo administrador.',
      code: 'TOKEN_REVOKED',
    };
  }

  if (new Date(tokenRecord.expires_at) <= new Date()) {
    return {
      status: 403,
      error: 'Este acesso expirou (validade de 12 horas encerrada). Solicite um novo link ou código ao despacho.',
      code: 'TOKEN_EXPIRED',
    };
  }

  const { data: route, error: routeErr } = await supabase
    .from('routes')
    .select('*, agent:system_users(name)')
    .eq('id', tokenRecord.route_id)
    .maybeSingle();

  if (routeErr) throw routeErr;

  if (!route || route.status === 'cancelled') {
    return {
      status: 403,
      error: 'Esta rota foi cancelada ou não está mais disponível.',
      code: 'ROUTE_CANCELLED',
    };
  }

  return { tokenRecord, route };
}

async function saveProofPhoto(supabase, req, { route_id, service_id, photo_base64, photo_mime_type }) {
  if (!photo_base64 || typeof photo_base64 !== 'string') return { id: null, url: null };

  let mimeType = (photo_mime_type || 'image/jpeg').toLowerCase();
  let rawBase64 = photo_base64.trim();

  const dataUrlMatch = rawBase64.match(/^data:([^;]+);base64,(.+)$/);
  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1].toLowerCase();
    rawBase64 = dataUrlMatch[2];
  }

  if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
  if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
    throw new Error('Formato de foto não suportado. Envie JPG, PNG ou WEBP.');
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (!buffer.length || buffer.length > MAX_PHOTO_BYTES) {
    throw new Error('Foto inválida ou maior que 5MB.');
  }

  const { data: photoRow, error } = await supabase
    .from('route_proof_photos')
    .insert({
      route_id,
      service_id,
      mime_type: mimeType,
      data_base64: rawBase64,
      size_bytes: buffer.length,
    })
    .select('id')
    .single();

  if (error) throw error;

  const publicOrigin = getPublicOrigin(req);
  return {
    id: photoRow.id,
    url: `${publicOrigin}/api/driver/photo/${photoRow.id}`,
  };
}

async function safeDeleteById(supabase, table, id) {
  if (!id) return;
  try {
    const query = supabase.from(table);
    if (typeof query.delete === 'function') {
      await query.delete().eq('id', id);
    }
  } catch (err) {
    console.warn(`[DRIVER_API] Falha no rollback em ${table} (${id}):`, err.message);
  }
}

/**
 * Grava foto + registro de detalhe (service_checklists ou service_failures) + atualização em services,
 * realizando rollback da foto e do detalhe se alguma etapa posterior falhar.
 */
async function persistServiceFinalization(supabase, req, {
  route,
  service_id,
  photo_base64,
  photo_mime_type,
  detailTable,
  buildDetailRow,
  serviceUpdate,
}) {
  const photo = await saveProofPhoto(supabase, req, {
    route_id: route.id,
    service_id,
    photo_base64,
    photo_mime_type,
  });

  let detailId = null;
  try {
    const detailRow = buildDetailRow(photo.url);
    const { data: insertedDetail, error: detailErr } = await supabase
      .from(detailTable)
      .insert(detailRow)
      .select('id')
      .single();

    if (detailErr) throw detailErr;
    detailId = insertedDetail?.id || null;

    const patch = {
      ...serviceUpdate(photo.url),
      ...(route.agent_id ? { agent_id: route.agent_id } : {}),
    };

    const { error: svcErr } = await supabase
      .from('services')
      .update(patch)
      .eq('id', service_id);

    if (svcErr) throw svcErr;

    return { podPhotoUrl: photo.url };
  } catch (err) {
    await safeDeleteById(supabase, detailTable, detailId);
    await safeDeleteById(supabase, 'route_proof_photos', photo.id);
    throw err;
  }
}

async function syncRouteCompletionStatus(supabase, route) {
  const stops = await getCompleteStopsForRoute(supabase, route);
  const allDone = stops.length > 0 && stops.every(
    (s) => s.service?.status === 'completed' || s.service?.status === 'cancelled'
  );

  const nowIso = new Date().toISOString();
  if (allDone) {
    await supabase
      .from('routes')
      .update({ status: 'completed', updated_at: nowIso })
      .eq('id', route.id);
    return 'completed';
  }

  if (route.status === 'assigned' || route.status === 'draft' || route.status === 'accepted') {
    await supabase
      .from('routes')
      .update({ status: 'in-progress', updated_at: nowIso })
      .eq('id', route.id);
    return 'in-progress';
  }

  await supabase
    .from('routes')
    .update({ updated_at: nowIso })
    .eq('id', route.id);
  return route.status;
}

async function handleDriverApi(req, res, url, supabase, corsHeaders) {
  const pathname = url.pathname;

  // ── GET /api/driver/photo/:id (público por UUID aleatório, usado em comprovantes) ──
  if (req.method === 'GET' && pathname.startsWith('/api/driver/photo/')) {
    const photoId = pathname.slice('/api/driver/photo/'.length).trim();
    if (!UUID_REGEX.test(photoId)) {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      res.end('Invalid photo id');
      return true;
    }

    const { data, error } = await supabase
      .from('route_proof_photos')
      .select('mime_type, data_base64')
      .eq('id', photoId)
      .maybeSingle();

    if (error || !data) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Photo not found');
      return true;
    }

    const buffer = Buffer.from(data.data_base64, 'base64');
    res.writeHead(200, {
      'Content-Type': data.mime_type || 'image/jpeg',
      'Content-Length': buffer.length,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(buffer);
    return true;
  }

  // ── GET /api/driver/admin/token-status?route_id=... ───────────────────────
  if (req.method === 'GET' && pathname === '/api/driver/admin/token-status') {
    const auth = await verifyAdminUser(req, supabase);
    if (auth.error) {
      sendJson(res, auth.status, { error: auth.error }, corsHeaders);
      return true;
    }

    const routeId = url.searchParams.get('route_id') || '';
    if (!UUID_REGEX.test(routeId)) {
      sendJson(res, 400, { error: 'route_id inválido.' }, corsHeaders);
      return true;
    }

    const { data: tokens, error } = await supabase
      .from('route_tokens')
      .select('*')
      .eq('route_id', routeId)
      .order('created_at', { ascending: false })
      .limit(5);

    if (error) {
      if (isMissingTableError(error)) {
        sendJson(res, 503, { error: 'Migração SQL pendente (route_tokens).', code: 'MIGRATION_PENDING' }, corsHeaders);
        return true;
      }
      sendJson(res, 500, { error: error.message }, corsHeaders);
      return true;
    }

    const now = new Date();
    const activeToken = (tokens || []).find((t) => !t.revoked && new Date(t.expires_at) > now) || null;
    const latestToken = activeToken || tokens?.[0] || null;

    sendJson(res, 200, {
      active_token: activeToken,
      latest_token: latestToken,
    }, corsHeaders);
    return true;
  }

  // ── GET /api/driver/admin/route-details?route_id=... ──────────────────────
  if (req.method === 'GET' && pathname === '/api/driver/admin/route-details') {
    const auth = await verifyAdminUser(req, supabase);
    if (auth.error) {
      sendJson(res, auth.status, { error: auth.error }, corsHeaders);
      return true;
    }

    const routeId = url.searchParams.get('route_id') || '';
    if (!UUID_REGEX.test(routeId)) {
      sendJson(res, 400, { error: 'route_id inválido.' }, corsHeaders);
      return true;
    }

    const { data: route, error: routeErr } = await supabase
      .from('routes')
      .select('*, agent:system_users(name)')
      .eq('id', routeId)
      .maybeSingle();

    if (routeErr || !route) {
      sendJson(res, 404, { error: 'Rota não encontrada.' }, corsHeaders);
      return true;
    }

    const stops = await getCompleteStopsForRoute(supabase, route);
    const progress = computeRouteProgress(stops, route.updated_at);

    let activeToken = null;
    let activityLogs = [];

    try {
      const { data: tokens } = await supabase
        .from('route_tokens')
        .select('id, access_code, expires_at, revoked, last_accessed_at, created_at')
        .eq('route_id', routeId)
        .eq('revoked', false)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(1);
      activeToken = tokens?.[0] || null;
    } catch (_) {}

    try {
      const { data: logs } = await supabase
        .from('route_activity_logs')
        .select('*')
        .eq('route_id', routeId)
        .order('created_at', { ascending: false })
        .limit(50);
      activityLogs = logs || [];
    } catch (_) {}

    sendJson(res, 200, {
      route,
      stops,
      progress,
      active_token: activeToken,
      activity_logs: activityLogs,
    }, corsHeaders);
    return true;
  }

  // Apenas POST daqui em diante
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' }, corsHeaders);
    return true;
  }

  // Leitura do body com limite de 10MB
  let body = '';
  let aborted = false;
  await new Promise((resolve) => {
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 10 * 1024 * 1024) {
        aborted = true;
        sendJson(res, 413, { error: 'Arquivo muito grande. Limite máximo de 10MB.' }, corsHeaders);
        req.destroy();
        resolve();
        return;
      }
      body += chunk.toString();
    });
    req.on('end', resolve);
  });

  if (aborted) return true;

  let payload = {};
  try {
    payload = JSON.parse(body || '{}');
  } catch (_) {
    sendJson(res, 400, { error: 'JSON inválido.' }, corsHeaders);
    return true;
  }

  try {
    // ── POST /api/driver/admin/generate-token ───────────────────────────────
    if (pathname === '/api/driver/admin/generate-token') {
      const auth = await verifyAdminUser(req, supabase);
      if (auth.error) {
        sendJson(res, auth.status, { error: auth.error }, corsHeaders);
        return true;
      }

      const { route_id, force_new = false } = payload;
      if (!UUID_REGEX.test(String(route_id || ''))) {
        sendJson(res, 400, { error: 'route_id inválido.' }, corsHeaders);
        return true;
      }

      const { data: route, error: routeErr } = await supabase
        .from('routes')
        .select('id, name, status')
        .eq('id', route_id)
        .maybeSingle();

      if (routeErr || !route) {
        sendJson(res, 404, { error: 'Rota não encontrada.' }, corsHeaders);
        return true;
      }

      if (route.status === 'cancelled') {
        sendJson(res, 400, { error: 'Não é possível gerar acesso para uma rota cancelada.' }, corsHeaders);
        return true;
      }

      const nowIso = new Date().toISOString();

      if (!force_new) {
        const { data: existing, error: existErr } = await supabase
          .from('route_tokens')
          .select('*')
          .eq('route_id', route_id)
          .eq('revoked', false)
          .gt('expires_at', nowIso)
          .order('created_at', { ascending: false })
          .limit(1);

        if (existErr) {
          if (isMissingTableError(existErr)) {
            sendJson(res, 503, {
              error: 'Tabela route_tokens não encontrada. Execute o script supabase/qr_code_route_access.sql no banco.',
              code: 'MIGRATION_PENDING',
            }, corsHeaders);
            return true;
          }
          throw existErr;
        }

        if (existing && existing[0]) {
          sendJson(res, 200, existing[0], corsHeaders);
          return true;
        }
      } else {
        await supabase
          .from('route_tokens')
          .update({ revoked: true, revoked_at: nowIso })
          .eq('route_id', route_id)
          .eq('revoked', false);
      }

      const tokenHex = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + TOKEN_TTL_HOURS * 60 * 60 * 1000).toISOString();

      let createdToken = null;
      let lastError = null;
      for (let attempt = 0; attempt < 10; attempt++) {
        const accessCode = generateAccessCode();
        const { data, error } = await supabase
          .from('route_tokens')
          .insert({
            route_id,
            token: tokenHex,
            access_code: accessCode,
            expires_at: expiresAt,
            revoked: false,
            created_by: auth.user.id,
          })
          .select('*')
          .single();

        if (!error) {
          createdToken = data;
          break;
        }
        if (error.code === '23505') {
          lastError = error;
          continue;
        }
        if (isMissingTableError(error)) {
          sendJson(res, 503, {
            error: 'Tabela route_tokens não encontrada. Execute o script supabase/qr_code_route_access.sql no banco.',
            code: 'MIGRATION_PENDING',
          }, corsHeaders);
          return true;
        }
        if (Object.keys(error || {}).length === 0) {
          sendJson(res, 503, {
            error: 'Cache da API do Supabase (PostgREST) desatualizado para a tabela route_tokens. Reinicie o container REST/PostgREST ou execute NOTIFY pgrst, \'reload schema\'.',
            code: 'PGRST_SCHEMA_CACHE_STALE',
          }, corsHeaders);
          return true;
        }
        throw error;
      }

      if (!createdToken) {
        throw lastError || new Error('Não foi possível gerar código único.');
      }

      await logRouteActivity(supabase, req, {
        route_id,
        token_id: createdToken.id,
        action: 'token_created',
        details: { access_code: createdToken.access_code, expires_at: createdToken.expires_at, force_new },
      });

      sendJson(res, 201, createdToken, corsHeaders);
      return true;
    }

    // ── POST /api/driver/admin/revoke-token ─────────────────────────────────
    if (pathname === '/api/driver/admin/revoke-token') {
      const auth = await verifyAdminUser(req, supabase);
      if (auth.error) {
        sendJson(res, auth.status, { error: auth.error }, corsHeaders);
        return true;
      }

      const { route_id } = payload;
      if (!UUID_REGEX.test(String(route_id || ''))) {
        sendJson(res, 400, { error: 'route_id inválido.' }, corsHeaders);
        return true;
      }

      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('route_tokens')
        .update({ revoked: true, revoked_at: nowIso })
        .eq('route_id', route_id)
        .eq('revoked', false);

      if (error) throw error;

      await logRouteActivity(supabase, req, {
        route_id,
        action: 'token_revoked',
        details: { revoked_by: auth.user.email || auth.user.id },
      });

      sendJson(res, 200, { success: true }, corsHeaders);
      return true;
    }

    // ── POST /api/driver/admin/routes-progress ──────────────────────────────
    if (pathname === '/api/driver/admin/routes-progress') {
      const auth = await verifyAdminUser(req, supabase);
      if (auth.error) {
        sendJson(res, auth.status, { error: auth.error }, corsHeaders);
        return true;
      }

      const routeIds = Array.isArray(payload.route_ids)
        ? Array.from(new Set(payload.route_ids.map(String).filter((id) => UUID_REGEX.test(id))))
        : [];

      if (routeIds.length === 0) {
        sendJson(res, 200, { progress: {} }, corsHeaders);
        return true;
      }

      const [routes, routeStops] = await Promise.all([
        fetchInChunks(routeIds, (chunk) =>
          supabase
            .from('routes')
            .select('id, status, updated_at, start_location_type, start_location_reference, end_location_type, end_location_reference')
            .in('id', chunk)
        ),
        fetchInChunks(
          routeIds,
          (chunk, from, to) =>
            supabase
              .from('route_stops')
              .select('id, route_id, service_id, sequence_number')
              .in('route_id', chunk)
              .order('route_id', { ascending: true })
              .order('sequence_number', { ascending: true })
              .order('id', { ascending: true })
              .range(from, to),
          { chunkSize: 25, paginate: true }
        ),
      ]);

      const serviceIdSet = new Set();
      for (const s of routeStops) {
        if (s.service_id) serviceIdSet.add(s.service_id);
      }
      for (const r of routes) {
        if (r.start_location_type === 'service' && r.start_location_reference) serviceIdSet.add(r.start_location_reference);
        if (r.end_location_type === 'service' && r.end_location_reference) serviceIdSet.add(r.end_location_reference);
      }

      const allServiceIds = Array.from(serviceIdSet);
      const serviceMap = new Map();
      const checklistSet = new Set();
      const failureSet = new Set();

      if (allServiceIds.length > 0) {
        const services = await fetchInChunks(allServiceIds, (chunk) =>
          supabase
            .from('services')
            .select('id, status, completed_at, updated_at, completion_details, failure_details')
            .in('id', chunk)
        );

        const missingChecklistIds = [];
        const missingFailureIds = [];

        for (const svc of services) {
          serviceMap.set(svc.id, svc);
          if (svc.status === 'completed' && !svc.completion_details) {
            missingChecklistIds.push(svc.id);
          } else if (svc.status === 'cancelled' && !svc.failure_details) {
            missingFailureIds.push(svc.id);
          }
        }

        // Consulta checklists/falhas apenas para registros legados sem JSON em services
        if (missingChecklistIds.length > 0 || missingFailureIds.length > 0) {
          const [checklists, failures] = await Promise.all([
            fetchInChunks(
              missingChecklistIds,
              (chunk, from, to) =>
                supabase
                  .from('service_checklists')
                  .select('service_id')
                  .in('service_id', chunk)
                  .range(from, to),
              { paginate: true, tolerateMissingTable: true }
            ),
            fetchInChunks(
              missingFailureIds,
              (chunk, from, to) =>
                supabase
                  .from('service_failures')
                  .select('service_id')
                  .in('service_id', chunk)
                  .range(from, to),
              { paginate: true, tolerateMissingTable: true }
            ),
          ]);

          for (const c of checklists) checklistSet.add(c.service_id);
          for (const f of failures) failureSet.add(f.service_id);
        }
      }

      // Buscar tokens ativos (tolerante caso tabela ainda não exista)
      const activeTokenByRoute = new Map();
      const nowIso = new Date().toISOString();
      const tokens = await fetchInChunks(
        routeIds,
        (chunk, from, to) =>
          supabase
            .from('route_tokens')
            .select('id, route_id, access_code, expires_at, last_accessed_at, created_at')
            .in('route_id', chunk)
            .eq('revoked', false)
            .gt('expires_at', nowIso)
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .range(from, to),
        { chunkSize: 50, paginate: true, tolerateMissingTable: true }
      );

      for (const t of tokens) {
        if (!activeTokenByRoute.has(t.route_id)) {
          activeTokenByRoute.set(t.route_id, {
            route_id: t.route_id,
            access_code: t.access_code,
            expires_at: t.expires_at,
            last_accessed_at: t.last_accessed_at,
          });
        }
      }

      const stopsByRoute = new Map();
      for (const s of routeStops) {
        if (!stopsByRoute.has(s.route_id)) stopsByRoute.set(s.route_id, []);
        stopsByRoute.get(s.route_id).push(s.service_id);
      }

      const progressMap = {};
      for (const r of routes) {
        const svcIds = new Set();
        if (r.start_location_type === 'service' && r.start_location_reference) svcIds.add(r.start_location_reference);
        for (const sid of stopsByRoute.get(r.id) || []) {
          if (sid) svcIds.add(sid);
        }
        if (r.end_location_type === 'service' && r.end_location_reference) svcIds.add(r.end_location_reference);

        const routeServices = [];
        for (const sid of svcIds) {
          const svc = serviceMap.get(sid);
          if (svc) routeServices.push(svc);
        }

        progressMap[r.id] = summarizeRouteServicesProgress(routeServices, {
          routeUpdatedAt: r.updated_at || null,
          legacyChecklistIds: checklistSet,
          legacyFailureIds: failureSet,
          activeToken: activeTokenByRoute.get(r.id) || null,
        });
      }

      sendJson(res, 200, { progress: progressMap }, corsHeaders);
      return true;
    }

    // ── POST /api/driver/validate ───────────────────────────────────────────
    if (pathname === '/api/driver/validate') {
      const resolved = await resolveActiveToken(supabase, payload);
      if (resolved.error) {
        sendJson(res, resolved.status, { error: resolved.error, code: resolved.code }, corsHeaders);
        return true;
      }

      const { tokenRecord, route } = resolved;

      // Atualiza last_accessed_at e registra log apenas na entrada inicial (ou quando log_access = true)
      if (payload.log_access !== false) {
        await supabase
          .from('route_tokens')
          .update({ last_accessed_at: new Date().toISOString() })
          .eq('id', tokenRecord.id);

        await logRouteActivity(supabase, req, {
          route_id: route.id,
          token_id: tokenRecord.id,
          action: 'token_accessed',
          details: { via: payload.access_code ? 'access_code' : 'qr_token' },
        });
      }

      const [stops, { data: paymentMethods }, { data: failureReasons }, { data: settings }] = await Promise.all([
        getCompleteStopsForRoute(supabase, route),
        supabase.from('payment_methods').select('id, name').eq('is_active', true).order('name'),
        supabase.from('service_failure_reasons').select('id, reason, is_other').eq('is_active', true).order('reason'),
        supabase.from('system_settings').select('company_name, company_phone').limit(1).maybeSingle(),
      ]);

      const progress = computeRouteProgress(stops, route.updated_at);

      sendJson(res, 200, {
        token: tokenRecord.token,
        access_code: tokenRecord.access_code,
        expires_at: tokenRecord.expires_at,
        route: {
          id: route.id,
          name: route.name,
          status: route.status,
          start_time: route.start_time,
          total_distance: route.total_distance,
          total_duration: route.total_duration,
          agent_name: formatAgentDisplay(route.agent?.name, route.agent_alias),
        },
        stops,
        progress,
        payment_methods: paymentMethods || [],
        failure_reasons: failureReasons || [],
        company: {
          name: settings?.company_name || 'Reciclo Suprimentos',
          phone: settings?.company_phone || null,
        },
      }, corsHeaders);
      return true;
    }

    // ── POST /api/driver/start-stop ─────────────────────────────────────────
    if (pathname === '/api/driver/start-stop') {
      const resolved = await resolveActiveToken(supabase, payload);
      if (resolved.error) {
        sendJson(res, resolved.status, { error: resolved.error, code: resolved.code }, corsHeaders);
        return true;
      }

      const { tokenRecord, route } = resolved;
      const { service_id } = payload;

      if (!UUID_REGEX.test(String(service_id || ''))) {
        sendJson(res, 400, { error: 'service_id inválido.' }, corsHeaders);
        return true;
      }

      const stops = await getCompleteStopsForRoute(supabase, route);
      const targetStop = stops.find((s) => s.service_id === service_id);

      if (!targetStop) {
        sendJson(res, 403, { error: 'Este serviço não pertence à rota autorizada.' }, corsHeaders);
        return true;
      }

      if (targetStop.service.status === 'completed' || targetStop.service.status === 'cancelled') {
        sendJson(res, 409, { error: 'Este serviço já foi finalizado.' }, corsHeaders);
        return true;
      }

      const nowIso = new Date().toISOString();
      const { error: updErr } = await supabase
        .from('services')
        .update({
          status: 'in-transit',
          updated_at: nowIso,
          ...(route.agent_id ? { agent_id: route.agent_id } : {}),
        })
        .eq('id', service_id);

      if (updErr) throw updErr;

      if (route.status === 'assigned' || route.status === 'draft' || route.status === 'accepted') {
        await supabase
          .from('routes')
          .update({ status: 'in-progress', updated_at: nowIso })
          .eq('id', route.id);
      }

      await logRouteActivity(supabase, req, {
        route_id: route.id,
        token_id: tokenRecord.id,
        service_id,
        action: 'stop_started',
      });

      sendJson(res, 200, { success: true }, corsHeaders);
      return true;
    }

    // ── POST /api/driver/complete-delivery ──────────────────────────────────
    if (pathname === '/api/driver/complete-delivery') {
      const resolved = await resolveActiveToken(supabase, payload);
      if (resolved.error) {
        sendJson(res, resolved.status, { error: resolved.error, code: resolved.code }, corsHeaders);
        return true;
      }

      const { tokenRecord, route } = resolved;
      const {
        service_id,
        responsible_name,
        payment_method_id,
        observations,
        swap_completed,
        photo_base64,
        photo_mime_type,
        latitude,
        longitude,
      } = payload;

      if (!UUID_REGEX.test(String(service_id || ''))) {
        sendJson(res, 400, { error: 'service_id inválido.' }, corsHeaders);
        return true;
      }

      const cleanResponsible = String(responsible_name || '').trim();
      if (!cleanResponsible) {
        sendJson(res, 400, { error: 'Informe o nome do recebedor.' }, corsHeaders);
        return true;
      }

      const stops = await getCompleteStopsForRoute(supabase, route);
      const targetStop = stops.find((s) => s.service_id === service_id);
      if (!targetStop) {
        sendJson(res, 403, { error: 'Este serviço não pertence à rota autorizada.' }, corsHeaders);
        return true;
      }
      if (targetStop.service.status === 'completed' || targetStop.service.status === 'cancelled') {
        sendJson(res, 409, { error: 'Este serviço já foi finalizado.' }, corsHeaders);
        return true;
      }

      const template =
        targetStop.service.completion_template &&
        typeof targetStop.service.completion_template === 'object'
          ? targetStop.service.completion_template
          : null;
      const cleanObs = String(observations || '').trim() || null;

      let paymentMethodName = null;
      const validPaymentId = payment_method_id && UUID_REGEX.test(String(payment_method_id)) ? payment_method_id : null;
      if (validPaymentId) {
        const { data: pm } = await supabase
          .from('payment_methods')
          .select('name')
          .eq('id', validPaymentId)
          .maybeSingle();
        paymentMethodName = pm?.name || null;
      }

      if (template?.action === 'entrega_receber' && !validPaymentId) {
        const { data: activePms } = await supabase
          .from('payment_methods')
          .select('id')
          .eq('is_active', true)
          .limit(1);
        if (activePms && activePms.length > 0) {
          sendJson(res, 400, { error: 'Informe a forma de pagamento recebida na entrega.' }, corsHeaders);
          return true;
        }
      }

      if (template?.action === 'troca' && swap_completed === false && !cleanObs) {
        sendJson(res, 400, { error: 'Descreva nas observações por que o item da troca não foi retirado.' }, corsHeaders);
        return true;
      }

      let paymentChanged = false;
      let expectedPaymentMethod = null;
      let isPaymentException = false;

      if (template?.action === 'somente_entregar' && validPaymentId) {
        paymentChanged = true;
        expectedPaymentMethod = 'Já pago';
        isPaymentException = true;
      } else if (
        (template?.action === 'entrega_receber' || template?.action === 'troca') &&
        validPaymentId
      ) {
        if (template.payment_method_id) {
          const { data: expPm } = await supabase
            .from('payment_methods')
            .select('name')
            .eq('id', template.payment_method_id)
            .maybeSingle();
          const expRawName = expPm?.name || null;
          const expectedIsCard = isCardPaymentName(expRawName);
          expectedPaymentMethod = expectedIsCard ? 'CARTÃO' : expRawName;

          const matchesExpected = expectedIsCard
            ? isCardPaymentName(paymentMethodName)
            : validPaymentId === template.payment_method_id;

          if (!matchesExpected) {
            paymentChanged = true;
            isPaymentException = !!paymentMethodName && !isStandardOnsitePayment(paymentMethodName);
          }
        } else if (template.action === 'troca') {
          paymentChanged = true;
          expectedPaymentMethod = 'Sem cobrança';
          isPaymentException = !!paymentMethodName && !isStandardOnsitePayment(paymentMethodName);
        }
      }

      if (isPaymentException && !cleanObs) {
        sendJson(
          res,
          400,
          { error: 'Descreva nas observações o motivo da alteração da forma de pagamento.' },
          corsHeaders
        );
        return true;
      }

      const nowIso = new Date().toISOString();
      const baseCompletionDetails = {
        responsibleName: cleanResponsible,
        paymentMethod: paymentMethodName,
        observations: cleanObs,
        completedAt: nowIso,
        ...(paymentChanged ? { paymentChanged: true, expectedPaymentMethod } : {}),
        ...(isPaymentException ? { isPaymentException: true } : {}),
        ...(template?.action === 'troca' ? { swapCompleted: swap_completed !== false } : {}),
      };

      const { podPhotoUrl } = await persistServiceFinalization(supabase, req, {
        route,
        service_id,
        photo_base64,
        photo_mime_type,
        detailTable: 'service_checklists',
        buildDetailRow: (photoUrl) => ({
          service_id,
          type: 'entrega',
          responsible_name: cleanResponsible,
          payment_method_id: validPaymentId,
          observations: cleanObs,
          latitude: typeof latitude === 'number' ? latitude : null,
          longitude: typeof longitude === 'number' ? longitude : null,
          completed_at: nowIso,
          photo_url: photoUrl,
        }),
        serviceUpdate: (photoUrl) => ({
          status: 'completed',
          completed_at: nowIso,
          updated_at: nowIso,
          completion_details: {
            ...baseCompletionDetails,
            podPhotoUrl: photoUrl,
          },
        }),
      });

      const newRouteStatus = await syncRouteCompletionStatus(supabase, route);

      await logRouteActivity(supabase, req, {
        route_id: route.id,
        token_id: tokenRecord.id,
        service_id,
        action: 'delivery_completed',
        details: {
          service_code: targetStop.service.service_id,
          responsible_name: cleanResponsible,
          payment_method: paymentMethodName,
          has_photo: !!podPhotoUrl,
          ...(paymentChanged ? { payment_changed: true, expected_payment: expectedPaymentMethod } : {}),
          ...(isPaymentException ? { is_payment_exception: true } : {}),
          ...(template?.action === 'troca' ? { swap_completed: swap_completed !== false } : {}),
        },
      });

      sendJson(res, 200, { success: true, route_status: newRouteStatus, pod_photo_url: podPhotoUrl }, corsHeaders);
      return true;
    }

    // ── POST /api/driver/complete-collection ────────────────────────────────
    if (pathname === '/api/driver/complete-collection') {
      const resolved = await resolveActiveToken(supabase, payload);
      if (resolved.error) {
        sendJson(res, resolved.status, { error: resolved.error, code: resolved.code }, corsHeaders);
        return true;
      }

      const { tokenRecord, route } = resolved;
      const {
        service_id,
        responsible_name,
        collected_items,
        observations,
        photo_base64,
        photo_mime_type,
        latitude,
        longitude,
      } = payload;

      if (!UUID_REGEX.test(String(service_id || ''))) {
        sendJson(res, 400, { error: 'service_id inválido.' }, corsHeaders);
        return true;
      }

      const cleanResponsible = String(responsible_name || '').trim();
      const cleanItems = String(collected_items || '').trim();
      if (!cleanResponsible || !cleanItems) {
        sendJson(res, 400, { error: 'Informe o responsável e os itens coletados.' }, corsHeaders);
        return true;
      }

      const stops = await getCompleteStopsForRoute(supabase, route);
      const targetStop = stops.find((s) => s.service_id === service_id);
      if (!targetStop) {
        sendJson(res, 403, { error: 'Este serviço não pertence à rota autorizada.' }, corsHeaders);
        return true;
      }
      if (targetStop.service.status === 'completed' || targetStop.service.status === 'cancelled') {
        sendJson(res, 409, { error: 'Este serviço já foi finalizado.' }, corsHeaders);
        return true;
      }

      const nowIso = new Date().toISOString();
      const cleanObs = String(observations || '').trim() || null;

      const { podPhotoUrl } = await persistServiceFinalization(supabase, req, {
        route,
        service_id,
        photo_base64,
        photo_mime_type,
        detailTable: 'service_checklists',
        buildDetailRow: (photoUrl) => ({
          service_id,
          type: 'coleta',
          responsible_name: cleanResponsible,
          collected_items: cleanItems,
          observations: cleanObs,
          latitude: typeof latitude === 'number' ? latitude : null,
          longitude: typeof longitude === 'number' ? longitude : null,
          completed_at: nowIso,
          photo_url: photoUrl,
        }),
        serviceUpdate: (photoUrl) => ({
          status: 'completed',
          completed_at: nowIso,
          updated_at: nowIso,
          completion_details: {
            responsibleName: cleanResponsible,
            collectedItems: cleanItems,
            observations: cleanObs,
            completedAt: nowIso,
            podPhotoUrl: photoUrl,
          },
        }),
      });

      const newRouteStatus = await syncRouteCompletionStatus(supabase, route);

      await logRouteActivity(supabase, req, {
        route_id: route.id,
        token_id: tokenRecord.id,
        service_id,
        action: 'collection_completed',
        details: {
          service_code: targetStop.service.service_id,
          responsible_name: cleanResponsible,
          collected_items: cleanItems,
          has_photo: !!podPhotoUrl,
        },
      });

      sendJson(res, 200, { success: true, route_status: newRouteStatus, pod_photo_url: podPhotoUrl }, corsHeaders);
      return true;
    }

    // ── POST /api/driver/fail-service ───────────────────────────────────────
    if (pathname === '/api/driver/fail-service') {
      const resolved = await resolveActiveToken(supabase, payload);
      if (resolved.error) {
        sendJson(res, resolved.status, { error: resolved.error, code: resolved.code }, corsHeaders);
        return true;
      }

      const { tokenRecord, route } = resolved;
      const {
        service_id,
        reason_id,
        observations,
        photo_base64,
        photo_mime_type,
        latitude,
        longitude,
      } = payload;

      if (!UUID_REGEX.test(String(service_id || '')) || !UUID_REGEX.test(String(reason_id || ''))) {
        sendJson(res, 400, { error: 'Serviço ou motivo inválido.' }, corsHeaders);
        return true;
      }

      const stops = await getCompleteStopsForRoute(supabase, route);
      const targetStop = stops.find((s) => s.service_id === service_id);
      if (!targetStop) {
        sendJson(res, 403, { error: 'Este serviço não pertence à rota autorizada.' }, corsHeaders);
        return true;
      }
      if (targetStop.service.status === 'completed' || targetStop.service.status === 'cancelled') {
        sendJson(res, 409, { error: 'Este serviço já foi finalizado.' }, corsHeaders);
        return true;
      }

      const { data: reasonRec } = await supabase
        .from('service_failure_reasons')
        .select('reason')
        .eq('id', reason_id)
        .maybeSingle();

      const nowIso = new Date().toISOString();
      const cleanObs = String(observations || '').trim() || null;
      const reasonLabel = reasonRec?.reason || 'Não informado';

      const { podPhotoUrl } = await persistServiceFinalization(supabase, req, {
        route,
        service_id,
        photo_base64,
        photo_mime_type,
        detailTable: 'service_failures',
        buildDetailRow: (photoUrl) => ({
          service_id,
          reason_id,
          observations: cleanObs,
          latitude: typeof latitude === 'number' ? latitude : null,
          longitude: typeof longitude === 'number' ? longitude : null,
          completed_at: nowIso,
          photo_url: photoUrl,
        }),
        serviceUpdate: (photoUrl) => ({
          status: 'cancelled',
          updated_at: nowIso,
          failure_details: {
            reason: reasonLabel,
            observations: cleanObs,
            completedAt: nowIso,
            podPhotoUrl: photoUrl,
          },
        }),
      });

      const newRouteStatus = await syncRouteCompletionStatus(supabase, route);

      await logRouteActivity(supabase, req, {
        route_id: route.id,
        token_id: tokenRecord.id,
        service_id,
        action: 'service_failed',
        details: {
          service_code: targetStop.service.service_id,
          reason: reasonLabel,
          has_photo: !!podPhotoUrl,
        },
      });

      sendJson(res, 200, { success: true, route_status: newRouteStatus, pod_photo_url: podPhotoUrl }, corsHeaders);
      return true;
    }

    sendJson(res, 404, { error: 'Endpoint de motorista não encontrado.' }, corsHeaders);
    return true;
  } catch (err) {
    console.error('[DRIVER_API] Erro inesperado:', err);
    const errMsg =
      err?.message ||
      err?.error_description ||
      err?.details ||
      (err && typeof err === 'object' && Object.keys(err).length > 0
        ? JSON.stringify(err)
        : 'Erro interno no servidor (verifique o cache de schema do PostgREST).');
    sendJson(res, 500, { error: errMsg }, corsHeaders);
    return true;
  }
}

module.exports = { handleDriverApi, fetchInChunks };
