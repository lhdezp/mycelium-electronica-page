import "server-only";
import { tool } from "ai";
import { z } from "zod";
import { db } from "@/lib/db";

const MAX_TOOL_RESULTS = 20;

/**
 * Herramientas de solo lectura del agente administrativo. Sirven para
 * responder consultas y para leer datos completos (por ejemplo, la
 * descripción actual de un ítem) antes de proponer un cambio.
 */
export const agentTools = {
  consultarCatalogo: tool({
    description: [
      "Consulta de solo lectura del catálogo.",
      "Devuelve hasta 20 ítems con su descripción completa, precio, estado y stock por sede.",
      "Úsala para responder preguntas sobre productos o para leer la descripción actual antes de proponer un cambio.",
    ].join(" "),
    inputSchema: z.object({
      consulta: z
        .string()
        .min(1)
        .max(120)
        .describe("Nombre, SKU, id del ítem o nombre de categoría que quieres buscar."),
      limite: z
        .number()
        .int()
        .min(1)
        .max(MAX_TOOL_RESULTS)
        .describe("Cantidad máxima de ítems a devolver."),
    }),
    execute: async ({ consulta, limite }) => {
      const term = consulta.trim();
      if (!term) return { total: 0, items: [] };

      const items = await db.catalogItem.findMany({
        where: {
          OR: [
            { id: term },
            { sku: { contains: term, mode: "insensitive" } },
            { name: { contains: term, mode: "insensitive" } },
            { description: { contains: term, mode: "insensitive" } },
            { category: { name: { contains: term, mode: "insensitive" } } },
          ],
        },
        include: {
          category: { select: { name: true } },
          inventory: { include: { location: { select: { name: true } } } },
        },
        orderBy: { name: "asc" },
        take: limite,
      });

      return {
        total: items.length,
        items: items.map((item) => ({
          id: item.id,
          nombre: item.name,
          tipo: item.kind,
          sku: item.sku,
          categoria: item.category?.name ?? null,
          descripcion: item.description,
          precio: Number(item.price),
          activo: item.isActive,
          destacado: item.isFeatured,
          stock: item.inventory
            .slice()
            .sort((left, right) => left.location.name.localeCompare(right.location.name))
            .map((row) => ({
              sedeId: row.locationId,
              sede: row.location.name,
              cantidad: row.quantity,
              minimo: row.minQuantity,
            })),
        })),
      };
    },
  }),
};
