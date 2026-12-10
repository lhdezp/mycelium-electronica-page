import { describe, expect, it } from "vitest";
import {
  agentProposalSchema,
  agentTurnSchema,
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

  it("accepts sequential operations on the same entity", () => {
    const parsed = agentProposalSchema.safeParse({
      summary: "Actualizar nombre y descripción del mismo ítem",
      changes: [
        {
          action: "UPDATE_ITEM",
          summary: "Cambiar nombre",
          payload: { itemId: "item-1", name: "SSD NVMe 2 TB" },
        },
        {
          action: "UPDATE_ITEM",
          summary: "Cambiar descripción",
          payload: { itemId: "item-1", description: "Texto nuevo" },
        },
      ],
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.changes).toHaveLength(2);
      expect(parsed.data.changes[1].payload).toEqual({
        itemId: "item-1",
        description: "Texto nuevo",
      });
    }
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

  it("deduplicates identical changes during normalization", () => {
    const raw = {
      summary: "Cambios idénticos",
      changes: [
        {
          action: "UPDATE_ITEM",
          summary: "Precio a 100",
          payload: { itemId: "item-1", price: 100 },
        },
        {
          action: "UPDATE_ITEM",
          summary: "Precio a 100 otra vez",
          payload: { price: 100, itemId: "item-1" },
        },
      ],
    };

    const normalized = normalizeProposalPayload(raw);
    expect(normalized.changes).toHaveLength(1);
    expect((normalized.changes[0].payload as { price: number }).price).toBe(100);
  });

  it("keeps sequential updates on the same item in order", () => {
    const raw = {
      summary: "Precio final 200",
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
    expect(normalized.changes).toHaveLength(2);
    expect((normalized.changes[0].payload as { price: number }).price).toBe(100);
    expect((normalized.changes[1].payload as { price: number }).price).toBe(200);
  });
});

describe("agent turn schema", () => {
  it("accepts a reply with no changes", () => {
    const parsed = agentTurnSchema.safeParse({
      reply: "Hay 12 productos activos y 3 con stock bajo.",
      proposal: { summary: "", changes: [] },
    });

    expect(parsed.success).toBe(true);
  });

  it("accepts a reply with a proposal", () => {
    const parsed = agentTurnSchema.safeParse({
      reply: "Voy a subir el precio del SSD.",
      proposal: {
        summary: "Subir precio del SSD",
        changes: [
          {
            action: "UPDATE_ITEM",
            summary: "Precio a 135000",
            payload: { itemId: "item-1", price: 135000 },
          },
        ],
      },
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.proposal.changes).toHaveLength(1);
    }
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
