import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getServiceFinalizationTimestamp,
  isDeliveryFailureService,
  mergeFinalizedServices,
} from "../src/utils/kanbanFinalized.ts";
import type { Service } from "../src/types/services.ts";

const makeService = (overrides: Partial<Service> = {}): Service => ({
  id: "svc-1",
  type: "entrega",
  service_id: "5001",
  customer_name: "Cliente Teste",
  address: "Rua A, 100",
  phone: "31999990000",
  status: "completed",
  ...overrides,
});

describe("kanbanFinalized", () => {
  it("identifica apenas serviços cancelados com failure_details como ocorrência de entrega", () => {
    assert.equal(isDeliveryFailureService(makeService({ status: "completed" })), false);
    assert.equal(
      isDeliveryFailureService(makeService({ status: "cancelled", failure_details: undefined })),
      false
    );
    assert.equal(
      isDeliveryFailureService(
        makeService({
          status: "cancelled",
          failure_details: { reason: "Cliente ausente", completedAt: "2026-12-14T11:00:00Z" },
        })
      ),
      true
    );
  });

  it("unifica concluídos e não realizados ordenando do mais recente para o mais antigo", () => {
    const c1 = makeService({
      id: "c1",
      status: "completed",
      completed_at: "2026-12-14T10:00:00Z",
    });
    const f1 = makeService({
      id: "f1",
      status: "cancelled",
      failure_details: {
        reason: "Estabelecimento fechado",
        completedAt: "2026-12-14T11:30:00Z",
        podPhotoUrl: "/api/driver/proof-photo/123",
      },
    });
    const c2 = makeService({
      id: "c2",
      status: "completed",
      completed_at: "2026-12-14T12:00:00Z",
    });

    const merged = mergeFinalizedServices([c1, c2], [f1]);

    assert.deepEqual(
      merged.map((s) => s.id),
      ["c2", "f1", "c1"]
    );
    assert.equal(getServiceFinalizationTimestamp(f1), Date.parse("2026-12-14T11:30:00Z"));
  });

  it("remove duplicatas caso o mesmo id apareça em ambas as listas", () => {
    const item = makeService({
      id: "dup-1",
      status: "cancelled",
      failure_details: { reason: "Endereço errado", completedAt: "2026-12-14T09:00:00Z" },
    });

    const merged = mergeFinalizedServices([item], [item]);
    assert.equal(merged.length, 1);
  });
});
