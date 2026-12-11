import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { QueryClient } from "@tanstack/react-query";
import { invalidateRouteAndServiceQueries } from "../src/utils/routeQueryInvalidation.ts";

describe("invalidateRouteAndServiceQueries", () => {
  it("invalida todas as query keys críticas de rotas e serviços preservando directions", async () => {
    const invalidated: unknown[] = [];
    const mockQueryClient = {
      invalidateQueries: async (filter: { queryKey: readonly unknown[] }) => {
        invalidated.push(filter.queryKey);
      },
    } as unknown as QueryClient;

    await invalidateRouteAndServiceQueries(mockQueryClient, {
      routeId: "route-123",
      includeAgentsData: true,
    });

    const serialized = invalidated.map((k) => JSON.stringify(k));

    assert.ok(serialized.includes('["routes"]'));
    assert.ok(serialized.includes('["route"]'));
    assert.ok(serialized.includes('["available_services"]'));
    assert.ok(serialized.includes('["route-stats"]'));
    assert.ok(serialized.includes('["routes-progress"]'));
    assert.ok(serialized.includes('["admin-route-details"]'));
    assert.ok(serialized.includes('["services"]'));
    assert.ok(serialized.includes('["services-kanban"]'));
    assert.ok(serialized.includes('["services-agents"]'));
    assert.ok(serialized.includes('["service-route-agent"]'));
    assert.ok(serialized.includes('["dashboard-stats"]'));
    assert.ok(serialized.includes('["agents-data"]'));
    assert.ok(serialized.includes('["route","route-123"]'));
    assert.ok(serialized.includes('["available_services","route-123"]'));
    assert.equal(
      serialized.some((key) => key.startsWith('["directions"')),
      false
    );
  });
});
