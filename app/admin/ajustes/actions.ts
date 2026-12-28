"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { ok, fail, type ActionResult } from "@/lib/action-result";
import { uploadImageBuffer, destroyImage, isCloudinaryConfigured } from "@/lib/cloudinary";
import { DEFAULT_BRANDING, normalizeHexColor } from "@/lib/branding";

const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const LOGO_FOLDER = "mycelium/brand";

type LogoSlotConfig = {
  urlKey: string;
  fileKey: string;
  label: string;
  allowedTypes: string[];
  allowedExtensions: string[];
};

type ResolvedLogo = {
  url: string | null;
  publicId: string | null;
  /** Previous Cloudinary asset that the caller should delete after saving. */
  replacedPublicId: string | null;
  /** True when this slot uploaded a new asset during this request. */
  uploadedNow: boolean;
};

class SettingsError extends Error {}

function fileExtension(name: string) {
  const index = name.lastIndexOf(".");
  return index === -1 ? "" : name.slice(index + 1).toLowerCase();
}

function readFile(formData: FormData, key: string): File | null {
  const value = formData.get(key);
  return value instanceof File && value.size > 0 ? value : null;
}

function assertAllowed(file: File, config: LogoSlotConfig) {
  const extension = fileExtension(file.name);
  const typeAllowed = config.allowedTypes.includes(file.type);
  const extensionAllowed = config.allowedExtensions.includes(extension);

  // Some browsers send an empty MIME type for SVG; the extension is enough in
  // that case, as long as the other signal matches.
  if (!typeAllowed && !extensionAllowed) {
    throw new SettingsError(
      `${config.label}: formato no permitido (usa ${config.allowedExtensions
        .map((item) => item.toUpperCase())
        .join(" o ")}).`,
    );
  }
}

/**
 * Resolves one logo slot from the form.
 *
 * - A new file is uploaded to Cloudinary and replaces the stored asset.
 * - No file plus an empty hidden field means the admin removed the logo.
 * - No file plus the current URL means untouched.
 */
async function resolveLogoSlot(
  formData: FormData,
  config: LogoSlotConfig,
  current: { url: string | null; publicId: string | null },
): Promise<ResolvedLogo> {
  const file = readFile(formData, config.fileKey);
  const submittedUrl = String(formData.get(config.urlKey) ?? "").trim();

  if (!file) {
    if (submittedUrl) {
      return {
        url: current.url,
        publicId: current.publicId,
        replacedPublicId: null,
        uploadedNow: false,
      };
    }
    return {
      url: null,
      publicId: null,
      replacedPublicId: current.publicId,
      uploadedNow: false,
    };
  }

  assertAllowed(file, config);

  if (file.size > LOGO_MAX_BYTES) {
    throw new SettingsError(`${config.label}: el archivo supera los 2 MB.`);
  }

  if (!isCloudinaryConfigured()) {
    throw new SettingsError(
      "Cloudinary no está configurado. No se puede guardar el logo.",
    );
  }

  const uploaded = await uploadImageBuffer(
    Buffer.from(await file.arrayBuffer()),
    LOGO_FOLDER,
  );

  return {
    url: uploaded.url,
    publicId: uploaded.publicId,
    replacedPublicId: current.publicId,
    uploadedNow: true,
  };
}

export async function updateSettingsAction(formData: FormData): Promise<ActionResult> {
  await requirePermission("SETTINGS_MANAGE");

  const get = (key: string) => String(formData.get(key) ?? "").trim();

  const exchangeRate = Math.max(1, Math.trunc(Number(get("exchangeRateCupPerUsd")) || 1));

  const current = await db.businessSettings.findUnique({
    where: { id: "singleton" },
    select: {
      logoUrl: true,
      logoPublicId: true,
      logoPngUrl: true,
      logoPngPublicId: true,
    },
  });

  let logo: ResolvedLogo;
  let logoPng: ResolvedLogo;

  try {
    logo = await resolveLogoSlot(
      formData,
      {
        urlKey: "logoUrl",
        fileKey: "logoFile",
        label: "Logo de la web",
        allowedTypes: ["image/svg+xml", "image/png", "image/webp"],
        allowedExtensions: ["svg", "png", "webp"],
      },
      {
        url: current?.logoUrl ?? null,
        publicId: current?.logoPublicId ?? null,
      },
    );

    logoPng = await resolveLogoSlot(
      formData,
      {
        urlKey: "logoPngUrl",
        fileKey: "logoPngFile",
        label: "Logo para iconos y redes",
        allowedTypes: ["image/png", "image/webp"],
        allowedExtensions: ["png", "webp"],
      },
      {
        url: current?.logoPngUrl ?? null,
        publicId: current?.logoPngPublicId ?? null,
      },
    );
  } catch (error) {
    if (error instanceof SettingsError) return fail(error.message);
    console.error("Logo upload failed", error);
    return fail("No se pudo subir el logo. Intenta de nuevo.");
  }

  const data = {
    businessName: get("businessName") || "Mycelium Electrónica",
    tagline: get("tagline"),
    heroTitle: get("heroTitle"),
    heroSubtitle: get("heroSubtitle"),
    about: get("about") || null,
    whatsapp: get("whatsapp") || null,
    email: get("email") || null,
    facebookUrl: get("facebookUrl") || null,
    instagramUrl: get("instagramUrl") || null,
    phone: get("phone") || null,
    address: get("address") || null,
    hours: get("hours") || null,
    currency: get("currency") === "USD" ? "USD" : "CUP",
    exchangeRateCupPerUsd: exchangeRate,
    showUsdPrices: formData.get("showUsdPrices") === "on",
    timezone: get("timezone") || "America/Argentina/Buenos_Aires",
    aiEnabled: formData.get("aiEnabled") === "on",
    shortName: get("shortName") || null,
    businessDescription: get("businessDescription") || null,
    defaultHashtag: get("defaultHashtag").replace(/^#/, "") || null,
    heroBulletins: get("heroBulletins") || null,
    brandPrimary: normalizeHexColor(get("brandPrimary"), DEFAULT_BRANDING.primary),
    brandAccent: normalizeHexColor(get("brandAccent"), DEFAULT_BRANDING.accent),
    brandNavy: normalizeHexColor(get("brandNavy"), DEFAULT_BRANDING.navy),
    logoUrl: logo.url,
    logoPublicId: logo.publicId,
    logoPngUrl: logoPng.url,
    logoPngPublicId: logoPng.publicId,
  };

  try {
    await db.businessSettings.upsert({
      where: { id: "singleton" },
      update: data,
      create: { id: "singleton", ...data },
    });
  } catch (error) {
    // The uploads succeeded but the database did not; roll back the new
    // assets so the old ones (still referenced) are not orphaned.
    console.error("Settings save failed", error);
    await Promise.all(
      [logo, logoPng]
        .filter((slot) => slot.uploadedNow && slot.publicId)
        .map((slot) => destroyImage(slot.publicId as string)),
    );
    return fail("No se pudieron guardar los ajustes. Intenta de nuevo.");
  }

  // The database now points to the new assets, so the old ones are safe to
  // delete. Failures are ignored inside destroyImage.
  const staleIds = new Set(
    [logo.replacedPublicId, logoPng.replacedPublicId].filter(
      (id): id is string => Boolean(id),
    ),
  );
  staleIds.delete(logo.publicId ?? "");
  staleIds.delete(logoPng.publicId ?? "");
  await Promise.all([...staleIds].map((publicId) => destroyImage(publicId)));

  revalidatePath("/", "layout");
  revalidatePath("/admin/ajustes");
  revalidatePath("/");
  revalidatePath("/manifest.webmanifest");
  return ok("Ajustes guardados.");
}
