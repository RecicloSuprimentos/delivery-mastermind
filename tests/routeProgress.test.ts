import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  computeLocalRouteProgress,
  getProgressBarSegments,
  getUniqueRouteServiceIds,
} from "../src/utils/routeProgress.ts";
import type { Route } from "../src/types/routes.ts";

const require = createRequire(import.meta.url);
const { summarizeRouteServicesProgress } = require("../crm-receiver/routeProgress.js");

const makeRoute = (overrides: Partial<Route> = {}): Route => ({
  id: "route-1",
  name: "Rota Centro",
  agent_id: "ag-1",
  agent_alias: null,
  start_time: "2026-12-14T10:00:00Z",
  total_distance: 1000,
  total_duration: 600,
  status: "in-progress",
  start_location_type: "operational_base",
  start_location_reference: "base-1",
  end_location_type: "operational_base",
  end_location_reference: "base-1",
  updated_at: "2026-12-14T10:00:00Z",
  agent: { name: "Motorista 1" },
  route_stops: [],
  ...overrides,
});

describe("summarizeRouteServicesProgress (backend crm-receiver)", () => {
  it("calcula percent estritamente por serviços concluídos sem inflar com falhas", () => {
    const services = [
      { id: "1", status: "completed", completed_at: "2026-12-14T11:00:00Z", completion_details: { responsibleName: "Ana" } },
      { id: "2", status: "completed", completed_at: "2026-12-14T11:10:00Z", completion_details: { responsibleName: "Bia" } },
      { id: "3", status: "cancelled", updated_at: "2026-12-14T11:20:00Z", failure_details: { reason: "Fechado", completedAt: "2026-12-14T11:25:00Z" } },
      { id: "4", status: "in-transit", updated_at: "2026-12-14T11:15:00Z" },
    ];

    const summary = summarizeRouteServicesProgress(services, {
      routeUpdatedAt: "2026-12-14T10:00:00Z",
    });

    assert.equal(summary.total, 4);
    assert.equal(summary.completed, 2);
    assert.equal(summary.failed, 1);
    assert.equal(summary.pending, 1);
    assert.equal(summary.in_transit, 1);
    assert.equal(summary.percent, 50);
    assert.equal(summary.failed_percent, 25);
    assert.equal(summary.treated_percent, 75);
    assert.equal(summary.proofs_count, 3);
    assert.equal(summary.last_updated_at, "2026-12-14T11:25:00Z");
  });

  it("retorna 0% concluído quando todos os serviços falharam", () => {
    const services = [
      { id: "1", status: "cancelled", failure_details: { reason: "Ausente" } },
      { id: "2", status: "cancelled", failure_details: { reason: "Recusado" } },
    ];

    const summary = summarizeRouteServicesProgress(services);
    assert.equal(summary.percent, 0);
    assert.equal(summary.failed_percent, 100);
    assert.equal(summary.treated_percent, 100);
  });

  it("retorna 100% quando todos os serviços foram concluídos e suporta legado sem JSON", () => {
    const services = [
      { id: "1", status: "completed", completion_details: null },
      { id: "2", status: "completed", completion_details: { responsibleName: "João" } },
    ];

    const summary = summarizeRouteServicesProgress(services, {
      legacyChecklistIds: new Set(["1"]),
    });

    assert.equal(summary.percent, 100);
    assert.equal(summary.failed_percent, 0);
    assert.equal(summary.proofs_count, 2);
  });
});

describe("routeProgress (frontend)", () => {
  it("deduplica serviços de início, paradas intermediárias e fim", () => {
    const route = makeRoute({
      start_location_type: "service",
      start_location_reference: "s-1",
      end_location_type: "service",
      end_location_reference: "s-3",
      route_stops: [
        { service_id: "s-1", service: { id: "s-1", status: "completed" } },
        { service_id: "s-2", service: { id: "s-2", status: "assigned" } },
        { service_id: "s-3", service: { id: "s-3", status: "cancelled" } },
      ],
    });

    assert.deepEqual(getUniqueRouteServiceIds(route), ["s-1", "s-2", "s-3"]);

    const local = computeLocalRouteProgress(route);
    assert.ok(local);
    assert.equal(local.total, 3);
    assert.equal(local.completed, 1);
    assert.equal(local.failed, 1);
    assert.equal(local.pending, 1);
    assert.equal(local.percent, 33);
    assert.equal(local.failed_percent, 33);
  });

  it("limita segmentos da barra para que concluídos + falhas não ultrapassem 100%", () => {
    assert.deepEqual(getProgressBarSegments({ percent: 67, failed: 1, total: 3 }), {
      completedPct: 67,
      failedPct: 33,
    });
    assert.deepEqual(getProgressBarSegments({ percent: 0, failed_percent: 100 }), {
      completedPct: 0,
      failedPct: 100,
    });
    assert.deepEqual(getProgressBarSegments({ percent: 67, failed_percent: 40 }), {
      completedPct: 67,
      failedPct: 33,
    });
  });
});
