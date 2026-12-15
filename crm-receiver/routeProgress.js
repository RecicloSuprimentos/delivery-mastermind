/**
 * Calcula o resumo único de progresso da rota a partir de seus serviços únicos.
 * O percentual principal (`percent`) representa estritamente o percentual de
 * serviços concluídos com sucesso (`completed / total`).
 */
function summarizeRouteServicesProgress(services, options = {}) {
  const {
    routeUpdatedAt = null,
    legacyChecklistIds = null,
    legacyFailureIds = null,
    activeToken = undefined,
  } = options;

  let completed = 0;
  let failed = 0;
  let inTransit = 0;
  let notStarted = 0;
  let proofsCount = 0;
  let lastUpdatedAt = routeUpdatedAt || null;

  for (const svc of services || []) {
    if (!svc) continue;

    if (svc.status === 'completed') completed++;
    else if (svc.status === 'cancelled') failed++;
    else if (svc.status === 'in-transit') inTransit++;
    else notStarted++;

    const hasProof = Boolean(
      svc.completion_details ||
        svc.failure_details ||
        (legacyChecklistIds && legacyChecklistIds.has(svc.id)) ||
        (legacyFailureIds && legacyFailureIds.has(svc.id))
    );
    if (hasProof) {
      proofsCount++;
    }

    const candidates = [
      svc.completed_at,
      svc.updated_at,
      svc.completion_details?.completedAt,
      svc.failure_details?.completedAt,
    ].filter(Boolean);

    for (const ts of candidates) {
      if (!lastUpdatedAt || new Date(ts) > new Date(lastUpdatedAt)) {
        lastUpdatedAt = ts;
      }
    }
  }

  const total = Array.isArray(services) ? services.length : 0;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const rawFailedPercent = total > 0 ? Math.round((failed / total) * 100) : 0;
  const failedPercent = Math.min(Math.max(0, 100 - percent), rawFailedPercent);
  const treatedPercent = total > 0 ? Math.round(((completed + failed) / total) * 100) : 0;

  const summary = {
    total,
    completed,
    failed,
    in_transit: inTransit,
    pending: notStarted + inTransit,
    not_started: notStarted,
    proofs_count: proofsCount,
    last_updated_at: lastUpdatedAt,
    percent,
    failed_percent: failedPercent,
    treated_percent: treatedPercent,
  };

  if (activeToken !== undefined) {
    summary.active_token = activeToken;
  }

  return summary;
}

module.exports = {
  summarizeRouteServicesProgress,
};
