import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  filterServicesBySearchTerm,
  hasEffectiveSearchTerm,
  MIN_SERVICE_SEARCH_LENGTH,
  normalizeEffectiveSearchTerm,
} from "../src/utils/serviceSearch.ts";

describe("serviceSearch (mínimo 4 caracteres)", () => {
  const sampleServices = [
    {
      id: "1",
      service_id: "5091",
      customer_name: "Empresa Alfa",
      address: "Rua Central, 10",
      phone: "31999990001",
      email: "alfa@teste.com",
      observations: "Entregar no portão",
    },
    {
      id: "2",
      service_id: "5092",
      customer_name: "Empresa Beta",
      address: "Av Brasil, 200",
      phone: "31999990002",
      email: "beta@teste.com",
      observations: null,
    },
  ];

  it("não executa busca quando há menos de 4 caracteres úteis", () => {
    assert.equal(MIN_SERVICE_SEARCH_LENGTH, 4);
    assert.equal(normalizeEffectiveSearchTerm(""), "");
    assert.equal(normalizeEffectiveSearchTerm("509"), "");
    assert.equal(normalizeEffectiveSearchTerm("  509  "), "");
    assert.equal(hasEffectiveSearchTerm("509"), false);

    const unfiltered = filterServicesBySearchTerm(sampleServices, "509");
    assert.equal(unfiltered.length, 2);
  });

  it("executa busca a partir de 4 caracteres ignorando maiúsculas e espaços nas pontas", () => {
    assert.equal(normalizeEffectiveSearchTerm(" 5091 "), "5091");
    assert.equal(hasEffectiveSearchTerm("5091"), true);

    const byCode = filterServicesBySearchTerm(sampleServices, "5091");
    assert.deepEqual(
      byCode.map((s) => s.id),
      ["1"]
    );

    const byCustomer = filterServicesBySearchTerm(sampleServices, "BETA");
    assert.deepEqual(
      byCustomer.map((s) => s.id),
      ["2"]
    );
  });
});
