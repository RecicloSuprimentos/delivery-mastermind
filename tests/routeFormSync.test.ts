import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildEmptyRouteFormSnapshot,
  buildRouteFormSnapshotFromRoute,
  filterAndSortRouteStops,
  hasRemoteRouteConflict,
  isRouteFormDirty,
  reconcileStopsWithFreshData,
} from "../src/utils/routeFormSync.ts";
import { queryKeys } from "../src/lib/queryKeys.ts";
import type { Service } from "../src/types/routes.ts";

const makeService = (overrides: Partial<Service> = {}): Service => ({
  id: "svc-1",
  type: "entrega",
  service_id: "1001",
  customer_name: "Cliente Teste",
  address: "Rua A, 100",
  phone: "31999990000",
  latitude: -19.9,
  longitude: -43.9,
  status: "assigned",
  observations: null,
  ...overrides,
});

describe("filterAndSortRouteStops", () => {
  it("ordena por sequence_number, remove duplicados e descarta cancelados", () => {
    const result = filterAndSortRouteStops([
      { sequence_number: 3, service: makeService({ id: "s3", status: "assigned" }) },
      { sequence_number: 1, service: makeService({ id: "s1", status: "completed" }) },
      { sequence_number: 2, service: makeService({ id: "s2", status: "cancelled" }) },
      { sequence_number: 4, service: makeService({ id: "s1", status: "completed" }) },
      { sequence_number: 5, service: null },
    ]);

    assert.deepEqual(
      result.map((s) => s.id),
      ["s1", "s3"]
    );
  });
});

describe("isRouteFormDirty & buildRouteFormSnapshotFromRoute", () => {
  it("detecta rascunho limpo e alteração apenas quando campos editáveis mudam", () => {
    const route = {
      id: "r1",
      name: "Rota Manhã",
      agent_id: "ag-1",
      agent_alias: "Ruan Alves",
      start_time: "2026-12-10T12:00:00+00:00",
      start_location_type: "operational_base" as const,
      start_location_reference: "base-1",
      end_location_type: "service" as const,
      end_location_reference: "svc-end",
      updated_at: "2026-12-10T12:05:00.123Z",
      route_stops: [
        { sequence_number: 2, service: makeService({ id: "s2" }) },
        { sequence_number: 1, service: makeService({ id: "s1" }) },
      ],
    };

    const baseline = buildRouteFormSnapshotFromRoute(route);
    assert.deepEqual(baseline.stopIds, ["s1", "s2"]);
    assert.equal(isRouteFormDirty(baseline, baseline), false);

    assert.equal(
      isRouteFormDirty({ ...baseline, stopIds: ["s2", "s1"] }, baseline),
      true
    );

    assert.equal(
      isRouteFormDirty({ ...baseline, stopIds: ["s1"] }, baseline),
      true
    );

    const empty = buildEmptyRouteFormSnapshot();
    assert.equal(isRouteFormDirty(empty, empty), false);
    assert.equal(isRouteFormDirty({ ...empty, name: "Rota Nova" }, empty), true);
  });

  it("limpa start/end service no snapshot se o serviço referenciado foi cancelado", () => {
    const snap = buildRouteFormSnapshotFromRoute({
      start_location_type: "service",
      start_location_reference: "svc-start",
      start_service: makeService({ id: "svc-start", status: "cancelled" }),
      end_location_type: "operational_base",
      end_location_reference: "base-1",
      route_stops: [],
    });

    assert.equal(snap.startLocationType, "operational_base");
    assert.equal(snap.selectedStartService, "");
  });
});

describe("hasRemoteRouteConflict", () => {
  it("compara updated_at em precisão de milissegundos evitando falso positivo de formato", () => {
    assert.equal(
      hasRemoteRouteConflict("2026-12-10T12:00:00.123+00:00", "2026-12-10T12:00:00.123Z"),
      false
    );
    assert.equal(
      hasRemoteRouteConflict("2026-12-10T12:00:00.123Z", "2026-12-10T12:00:01.000Z"),
      true
    );
  });
});

describe("reconcileStopsWithFreshData", () => {
  it("atualiza status operacional e remove serviço cancelado mantendo rascunho de edição", () => {
    const current = [
      makeService({ id: "s1", status: "assigned" }),
      makeService({ id: "s2", status: "assigned" }),
    ];
    const remoteStops = [
      makeService({ id: "s1", status: "completed" }),
      makeService({ id: "s2", status: "cancelled" }),
    ];

    const res = reconcileStopsWithFreshData(current, [], remoteStops);
    assert.equal(res.changed, true);
    assert.equal(res.droppedCount, 1);
    assert.equal(res.stops.length, 1);
    assert.equal(res.stops[0].id, "s1");
    assert.equal(res.stops[0].status, "completed");
  });

  it("remove do rascunho de criação serviço que sumiu da pool disponível", () => {
    const current = [
      makeService({ id: "s1", status: "not-assigned" }),
      makeService({ id: "s2", status: "not-assigned" }),
    ];
    const freshPool = [makeService({ id: "s1", status: "not-assigned" })];

    const res = reconcileStopsWithFreshData(current, freshPool, [], {
      dropMissingFromPool: true,
    });

    assert.equal(res.changed, true);
    assert.equal(res.droppedCount, 1);
    assert.deepEqual(
      res.stops.map((s) => s.id),
      ["s1"]
    );
  });
});

describe("queryKeys factory", () => {
  it("mantém prefixos hierárquicos consistentes com invalidação", () => {
    assert.equal(queryKeys.routes.detail("abc")[0], queryKeys.routes.detailPrefix[0]);
    assert.equal(
      queryKeys.routes.availableServices("abc")[0],
      queryKeys.routes.availableServicesPrefix[0]
    );
    assert.equal(queryKeys.routes.stats("abc")[0], queryKeys.routes.statsPrefix[0]);
    assert.equal(queryKeys.routes.progress("a,b")[0], queryKeys.routes.progressPrefix[0]);
    assert.deepEqual(queryKeys.settings.system, ["systemSettings"]);
  });
});
