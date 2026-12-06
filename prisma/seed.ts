import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const username = (process.env.SEED_ADMIN_USERNAME ?? "admin").toLowerCase();
  const isProduction =
    process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";

  // Never reset an existing admin on re-seed. This keeps production credentials
  // and roles intact when the seed is run again after a deploy.
  const existingAdmin = await prisma.user.findUnique({ where: { username } });
  if (!existingAdmin) {
    const configuredPassword = process.env.SEED_ADMIN_PASSWORD;
    if (isProduction && !configuredPassword) {
      throw new Error(
        "Definí SEED_ADMIN_PASSWORD antes de correr el seed en producción.",
      );
    }
    if (isProduction && configuredPassword === "cambiar-esta-clave") {
      throw new Error(
        "SEED_ADMIN_PASSWORD no puede ser el valor por defecto en producción.",
      );
    }

    const password = configuredPassword ?? "cambiar-esta-clave";
    const passwordHash = await bcrypt.hash(password, 12);

    await prisma.user.create({
      data: {
        username,
        name: process.env.SEED_ADMIN_NAME ?? "Administrador",
        passwordHash,
        role: "ADMIN",
      },
    });
  }

  await prisma.businessSettings.upsert({
    where: { id: "singleton" },
    update: {},
    create: {
      id: "singleton",
      businessName: "Mycelium Electrónica",
      tagline: "Tecnología que resuelve.",
      heroTitle: "Reparación y mantenimiento de PC y laptops",
      heroSubtitle:
        "Diagnóstico preciso, soluciones reales. Tu equipo, en buenas manos.",
      about:
        "Somos un taller de electrónica especializado en reparación, mantenimiento y venta de componentes. Trabajamos con diagnóstico claro, presupuesto sin sorpresas y garantía real.",
      whatsapp: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "",
      email: process.env.BUSINESS_EMAIL ?? "hola@myceliumelectronica.com",
      facebookUrl: process.env.FACEBOOK_URL ?? "",
      address: "Buenos Aires, Argentina",
      hours: "Lunes a viernes de 9 a 18 h. Sábados de 9 a 13 h.",
      currency: "CUP",
      exchangeRateCupPerUsd: Number(process.env.SEED_CUP_PER_USD ?? 400) || 400,
      showUsdPrices: true,
      aiEnabled: false,
    },
  });

  const location = await prisma.location.upsert({
    where: { slug: "sede-central" },
    update: {},
    create: {
      name: "Sede Central",
      slug: "sede-central",
      address: "Buenos Aires, Argentina",
      phone: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? null,
      hours: "Lunes a viernes de 9 a 18 h",
    },
  });

  const categories = [
    { name: "Reparación", slug: "reparacion", sortOrder: 1 },
    { name: "Mantenimiento", slug: "mantenimiento", sortOrder: 2 },
    { name: "Componentes", slug: "componentes", sortOrder: 3 },
    { name: "Accesorios", slug: "accesorios", sortOrder: 4 },
  ];

  const categoryMap = new Map<string, string>();
  for (const category of categories) {
    const saved = await prisma.category.upsert({
      where: { slug: category.slug },
      update: { name: category.name, sortOrder: category.sortOrder },
      create: category,
    });
    categoryMap.set(category.slug, saved.id);
  }

  const items = [
    {
      kind: "SERVICE" as const,
      name: "Diagnóstico de PC o notebook",
      slug: "diagnostico-pc-notebook",
      sku: "SRV-DIAG-001",
      description:
        "Revisión completa de hardware y software. Informe técnico y presupuesto claro antes de intervenir.",
      priceCents: 1500000,
      categorySlug: "reparacion",
      durationMinutes: 45,
      warrantyDays: 7,
      isFeatured: true,
    },
    {
      kind: "SERVICE" as const,
      name: "Limpieza y mantenimiento preventivo",
      slug: "limpieza-mantenimiento-preventivo",
      sku: "SRV-MANT-001",
      description:
        "Limpieza interna, cambio de pasta térmica, revisión de ventilación y test de estabilidad.",
      priceCents: 2500000,
      categorySlug: "mantenimiento",
      durationMinutes: 90,
      warrantyDays: 30,
      isFeatured: true,
    },
    {
      kind: "SERVICE" as const,
      name: "Reparación de placa madre",
      slug: "reparacion-placa-madre",
      sku: "SRV-BOARD-001",
      description:
        "Diagnóstico a nivel componente, microsoldadura y reparación de circuitos de alimentación.",
      priceCents: 4500000,
      categorySlug: "reparacion",
      durationMinutes: 180,
      warrantyDays: 90,
    },
    {
      kind: "SERVICE" as const,
      name: "Instalación de SSD y migración de datos",
      slug: "instalacion-ssd-migracion",
      sku: "SRV-SSD-001",
      description:
        "Instalación de unidad SSD, clonado del sistema y optimización de arranque.",
      priceCents: 1800000,
      categorySlug: "mantenimiento",
      durationMinutes: 60,
      warrantyDays: 30,
    },
    {
      kind: "PRODUCT" as const,
      name: "SSD NVMe 1 TB",
      slug: "ssd-nvme-1tb",
      sku: "PRD-SSD-1TB",
      description:
        "Unidad de estado sólido NVMe de alto rendimiento para notebooks y PCs compatibles.",
      priceCents: 12000000,
      costCents: 8500000,
      categorySlug: "componentes",
      warrantyDays: 365,
      isFeatured: true,
    },
    {
      kind: "PRODUCT" as const,
      name: "Memoria RAM DDR4 16 GB",
      slug: "memoria-ram-ddr4-16gb",
      sku: "PRD-RAM-16GB",
      description:
        "Módulo de memoria DDR4 de 16 GB, ideal para equipos de trabajo y gaming.",
      priceCents: 6500000,
      costCents: 4800000,
      categorySlug: "componentes",
      warrantyDays: 365,
    },
    {
      kind: "PRODUCT" as const,
      name: "Pasta térmica premium",
      slug: "pasta-termica-premium",
      sku: "PRD-THERM-001",
      description:
        "Compuesto térmico de alta conductividad para CPU y GPU. Aplicación profesional incluida.",
      priceCents: 1200000,
      costCents: 650000,
      categorySlug: "accesorios",
    },
    {
      kind: "PRODUCT" as const,
      name: "Cargador universal 65 W",
      slug: "cargador-universal-65w",
      sku: "PRD-CHARGER-65W",
      description:
        "Cargador compacto con conectores intercambiables y protección contra sobrecarga.",
      priceCents: 8900000,
      costCents: 6200000,
      categorySlug: "accesorios",
      warrantyDays: 180,
    },
    {
      kind: "PRODUCT" as const,
      name: "Soporte ergonómico para notebook",
      slug: "soporte-ergonomico-notebook",
      sku: "PRD-STAND-001",
      description:
        "Soporte de aluminio regulable para mejorar la postura y la ventilación del equipo.",
      priceCents: 4500000,
      costCents: 2800000,
      categorySlug: "accesorios",
    },
  ];

  const itemMap = new Map<string, string>();
  for (const item of items) {
    const categoryId = categoryMap.get(item.categorySlug);
    if (!categoryId) continue;

    const saved = await prisma.catalogItem.upsert({
      where: { sku: item.sku },
      update: {
        name: item.name,
        description: item.description,
        priceCents: item.priceCents,
        costCents: "costCents" in item ? item.costCents : 0,
        categoryId,
        kind: item.kind,
        durationMinutes: "durationMinutes" in item ? item.durationMinutes : null,
        warrantyDays: "warrantyDays" in item ? item.warrantyDays : null,
        isFeatured: "isFeatured" in item ? item.isFeatured : false,
        isActive: true,
      },
      create: {
        kind: item.kind,
        name: item.name,
        slug: item.slug,
        sku: item.sku,
        description: item.description,
        priceCents: item.priceCents,
        costCents: "costCents" in item ? item.costCents : 0,
        categoryId,
        durationMinutes: "durationMinutes" in item ? item.durationMinutes : null,
        warrantyDays: "warrantyDays" in item ? item.warrantyDays : null,
        isFeatured: "isFeatured" in item ? item.isFeatured : false,
      },
    });

    itemMap.set(item.sku, saved.id);

    await prisma.locationItem.upsert({
      where: { locationId_itemId: { locationId: location.id, itemId: saved.id } },
      update: { isAvailable: true },
      create: { locationId: location.id, itemId: saved.id },
    });

    if (item.kind === "PRODUCT") {
      await prisma.inventory.upsert({
        where: { locationId_itemId: { locationId: location.id, itemId: saved.id } },
        update: {},
        create: {
          locationId: location.id,
          itemId: saved.id,
          quantity: 8,
          minQuantity: 2,
        },
      });
    }
  }

  const existingDiscount = await prisma.discountGroup.findFirst({
    where: { name: "Servicios de mantenimiento" },
  });

  const discount =
    existingDiscount ??
    (await prisma.discountGroup.create({
      data: {
        name: "Servicios de mantenimiento",
        description: "10% en servicios de diagnóstico y mantenimiento preventivo.",
        type: "PERCENT",
        value: 10,
        minQuantity: 1,
        priority: 10,
        isActive: true,
      },
    }));

  const discountItemSkus = ["SRV-DIAG-001", "SRV-MANT-001", "SRV-SSD-001"];
  for (const sku of discountItemSkus) {
    const itemId = itemMap.get(sku);
    if (!itemId) continue;
    await prisma.discountGroupItem.upsert({
      where: { groupId_itemId: { groupId: discount.id, itemId } },
      update: {},
      create: { groupId: discount.id, itemId },
    });
  }

  console.log(`Seed completo. Admin: ${username}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
