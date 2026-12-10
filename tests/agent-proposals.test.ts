import { describe, expect, it } from "vitest";
import {
  agentProposalSchema,
  describeProposal,
  MAX_AGENT_OPERATIONS,
  normalizeProposalPayload,
} from "@/lib/agent/proposals";

describe("agent proposal batch schema", () => {
  it("accepts a batch of operations within the limit", () => {
    const parsed = agentProposalSchema.safeParse({
      summary: "Actualizar SSD y memoria",
      changes: [
        {
          action: "UPDATE_ITEM",
          summary: "Subir SSD a 135000",
          payload: { itemId: "item-1", price: 135000 },
        },
        {
          action: "UPDATE_ITEM",
          summary: "Bajar RAM a 45000",
          payload: { itemId: "item-2", price: 45000 },
        },
      ],
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.changes).toHaveLength(2);
    }
  });

  it("rejects an empty changes list", () => {
    const parsed = agentProposalSchema.safeParse({
      summary: "Sin cambios",
      changes: [],
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects batches with more than MAX_AGENT_OPERATIONS", () => {
    const changes = Array.from({ length: MAX_AGENT_OPERATIONS + 1 }, (_, index) => ({
      action: "UPDATE_ITEM" as const,
      summary: `Item ${index}`,
      payload: { itemId: `item-${index}`, price: 1000 + index },
    }));

    const parsed = agentProposalSchema.safeParse({
      summary: "Lote gigante",
      changes,
    });

    expect(parsed.success).toBe(false);
  });

  it("rejects duplicate operations on the same entity", () => {
    const parsed = agentProposalSchema.safeParse({
      summary: "Operaciones duplicadas",
      changes: [
        {
          action: "UPDATE_ITEM",
          summary: "Subir precio",
          payload: { itemId: "item-1", price: 1000 },
        },
        {
          action: "UPDATE_ITEM",
          summary: "Editar costo",
          payload: { itemId: "item-1", cost: 500 },
        },
      ],
    });

    expect(parsed.success).toBe(false);
  });
});

describe("normalizeProposalPayload", () => {
  it("migrates legacy single-action payloads to the batch structure", () => {
    const legacy = {
      action: "UPDATE_ITEM",
      summary: "Sube el precio del SSD",
      payload: { itemId: "item-1", price: 120000, cost: 90000 },
    };

    const normalized = normalizeProposalPayload(legacy);
    expect(normalized.changes).toHaveLength(1);
    expect(normalized.changes[0].action).toBe("UPDATE_ITEM");
    expect(normalized.changes[0].payload).toEqual(legacy.payload);
  });

  it("deduplicates redundant changes during normalization", () => {
    const raw = {
      summary: "Cambios redundantes",
      changes: [
        {
          action: "UPDATE_ITEM",
          summary: "Precio a 100",
          payload: { itemId: "item-1", price: 100 },
        },
        {
          action: "UPDATE_ITEM",
          summary: "Precio a 200",
          payload: { itemId: "item-1", price: 200 },
        },
      ],
    };

    const normalized = normalizeProposalPayload(raw);
    expect(normalized.changes).toHaveLength(1);
    expect((normalized.changes[0].payload as { price: number }).price).toBe(100);
  });
});

describe("describeProposal", () => {
  it("summarizes single operation proposals with the exact operation label", () => {
    const proposal = {
      summary: "Actualizar precio",
      changes: [
        {
          action: "UPDATE_ITEM" as const,
          summary: "Cambiar precio",
          payload: { itemId: "item-1", price: 1000, name: "SSD" },
        },
      ],
    };

    const described = describeProposal(proposal);
    expect(described.label).toBe("Editar ítem");
    expect(described.details).toHaveLength(1);
    expect(described.details[0].target).toBe("SSD");
  });

  it("summarizes batch proposals with an aggregate count label", () => {
    const proposal = {
      summary: "Actualizar catálogo",
      changes: [
        {
          action: "UPDATE_ITEM" as const,
          summary: "Cambiar precio",
          payload: { itemId: "item-1", price: 1000, name: "SSD" },
        },
        {
          action: "CREATE_CATEGORY" as const,
          summary: "Crear categoría",
          payload: { name: "Almacenamiento" },
        },
      ],
    };

    const described = describeProposal(proposal);
    expect(described.label).toBe("2 cambios");
    expect(described.details).toHaveLength(2);
  });
});
