import { z } from "zod";

export const loginSchema = z.object({
  username: z
    .string()
    .min(3, "El usuario debe tener al menos 3 caracteres.")
    .max(40, "El usuario es demasiado largo."),
  password: z.string().min(1, "Ingresa tu contraseña."),
});

export const categorySchema = z.object({
  name: z.string().min(2).max(80),
  description: z.string().max(500).optional().or(z.literal("")),
  sortOrder: z.coerce.number().int().default(0),
  isActive: z.coerce.boolean().default(true),
});

export const catalogItemSchema = z.object({
  kind: z.enum(["PRODUCT", "SERVICE"]),
  name: z.string().min(2).max(140),
  sku: z.string().min(2).max(60),
  categoryId: z.string().min(1),
  description: z.string().max(4000).optional().or(z.literal("")),
  price: z.coerce.number().min(0),
  cost: z.coerce.number().min(0).default(0),
  durationMinutes: z.coerce.number().int().min(0).optional(),
  warrantyDays: z.coerce.number().int().min(0).optional(),
  isActive: z.coerce.boolean().default(true),
  isFeatured: z.coerce.boolean().default(false),
  imageUrl: z.string().url().optional().or(z.literal("")),
  priceCurrency: z.enum(["CUP", "USD"]).default("CUP"),
});

export const discountSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(500).optional().or(z.literal("")),
  type: z.enum(["PERCENT", "FIXED"]),
  value: z.coerce.number().min(0),
  minQuantity: z.coerce.number().int().min(1).default(1),
  priority: z.coerce.number().int().default(0),
  isActive: z.coerce.boolean().default(true),
  stackable: z.coerce.boolean().default(false),
  startsAt: z.string().optional().or(z.literal("")),
  endsAt: z.string().optional().or(z.literal("")),
  itemIds: z.array(z.string()).default([]),
});

export const locationSchema = z.object({
  name: z.string().min(2).max(100),
  address: z.string().max(200).optional().or(z.literal("")),
  phone: z.string().max(50).optional().or(z.literal("")),
  hours: z.string().max(200).optional().or(z.literal("")),
  isActive: z.coerce.boolean().default(true),
});

export const saleSchema = z.object({
  locationId: z.string().min(1),
  customerName: z.string().max(120).optional().or(z.literal("")),
  customerPhone: z.string().max(60).optional().or(z.literal("")),
  paymentMethod: z.enum(["CASH", "TRANSFER", "CARD", "OTHER"]).default("CASH"),
  notes: z.string().max(1000).optional().or(z.literal("")),
  clientOperationId: z.string().optional(),
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        quantity: z.coerce.number().int().min(1),
        unitPrice: z.coerce.number().min(0),
        discount: z.coerce.number().min(0).default(0),
        intake: z.boolean().optional(),
      }),
    )
    .min(1),
});

export const syncSchema = z.object({
  operations: z
    .array(
      z.discriminatedUnion("type", [
        z.object({
          operationId: z.string().min(8),
          type: z.literal("STOCK_ADJUSTMENT"),
          payload: z.object({
            locationId: z.string(),
            itemId: z.string(),
            quantity: z.coerce.number().int(),
            reason: z.string().max(300).optional(),
            baseVersion: z.coerce.number().int().optional(),
          }),
        }),
        z.object({
          operationId: z.string().min(8),
          type: z.literal("SALE"),
          payload: saleSchema,
        }),
        z.object({
          operationId: z.string().min(8),
          type: z.literal("VOID_SALE"),
          payload: z.object({ saleId: z.string().min(1) }),
        }),
        z.object({
          operationId: z.string().min(8),
          type: z.literal("FINISH_SERVICE_ORDER"),
          payload: z.object({ serviceOrderId: z.string().min(1) }),
        }),
      ]),
    )
    .max(100),
});

export const settingsSchema = z.object({
  businessName: z.string().min(2).max(120),
  tagline: z.string().max(200).optional().or(z.literal("")),
  heroTitle: z.string().max(200).optional().or(z.literal("")),
  heroSubtitle: z.string().max(300).optional().or(z.literal("")),
  about: z.string().max(4000).optional().or(z.literal("")),
  whatsapp: z.string().max(40).optional().or(z.literal("")),
  email: z.string().email().optional().or(z.literal("")),
  facebookUrl: z.string().url().optional().or(z.literal("")),
  instagramUrl: z.string().url().optional().or(z.literal("")),
  phone: z.string().max(50).optional().or(z.literal("")),
  address: z.string().max(200).optional().or(z.literal("")),
  hours: z.string().max(200).optional().or(z.literal("")),
  currency: z.enum(["CUP", "USD"]).default("CUP"),
  exchangeRateCupPerUsd: z.coerce.number().int().min(1).default(1),
  showUsdPrices: z.coerce.boolean().default(true),
  timezone: z.string().max(80).default("America/Argentina/Buenos_Aires"),
  aiEnabled: z.coerce.boolean().default(false),
});

export const userSchema = z.object({
  name: z.string().min(2).max(100),
  username: z.string().min(3).max(40),
  password: z.string().min(8).max(200),
  role: z.enum(["ADMIN", "WORKER"]).default("WORKER"),
});

export const aiProviderSchema = z.object({
  provider: z.enum(["OPENAI", "OPENROUTER", "GOOGLE", "AGNES"]),
  label: z.string().min(2).max(80),
  model: z.string().min(1).max(120),
  apiKey: z.string().optional().or(z.literal("")),
  isEnabled: z.coerce.boolean().default(true),
  isDefault: z.coerce.boolean().default(false),
  temperature: z.coerce.number().min(0).max(2).default(0.4),
  maxOutputTokens: z.coerce.number().int().min(100).max(8000).default(1200),
  monthlyBudget: z.coerce.number().min(0).default(0),
});
