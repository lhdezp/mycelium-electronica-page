import { db } from "@/lib/db";
import { ApiError, apiJson, handleApi } from "@/lib/api/v1/http";
import { destroyImage, isCloudinaryConfigured, uploadImageBuffer } from "@/lib/cloudinary";
import { DEFAULT_BRANDING, normalizeHexColor } from "@/lib/branding";
import { getSettings } from "@/lib/settings";
import {
  asBoolean,
  readMixedRequest,
  requireStaffPermission,
  trimmed,
  type UploadedFile,
} from "@/lib/api/v1/admin/helpers";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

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
  replacedPublicId: string | null;
  uploadedNow: boolean;
};

class SettingsError extends Error {}

function fileExtension(name: string) {
  const index = name.lastIndexOf(".");
  return index === -1 ? "" : name.slice(index + 1).toLowerCase();
}

function assertAllowed(file: UploadedFile, config: LogoSlotConfig) {
  const extension = fileExtension(file.name);
  const typeAllowed = config.allowedTypes.includes(file.mime);
  const extensionAllowed = config.allowedExtensions.includes(extension);
  if (!typeAllowed && !extensionAllowed) {
    throw new SettingsError(
      `${config.label}: formato no permitido (usa ${config.allowedExtensions
        .map((item) => item.toUpperCase())
        .join(" o ")}).`,
    );
  }
}

async function resolveLogoSlot(
  body: Record<string, unknown>,
  files: Record<string, UploadedFile>,
  config: LogoSlotConfig,
  current: { url: string | null; publicId: string | null },
): Promise<ResolvedLogo> {
  const file = files[config.fileKey] ?? null;
  const submittedUrl = trimmed(body[config.urlKey]);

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

  const uploaded = await uploadImageBuffer(file.buffer, LOGO_FOLDER);

  return {
    url: uploaded.url,
    publicId: uploaded.publicId,
    replacedPublicId: current.publicId,
    uploadedNow: true,
  };
}

export async function GET(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "SETTINGS_MANAGE");
    const [record, fallback] = await Promise.all([
      db.businessSettings.findUnique({ where: { id: "singleton" } }),
      getSettings(),
    ]);

    return apiJson({
      settings: {
        businessName: record?.businessName ?? fallback.businessName,
        tagline: record?.tagline ?? fallback.tagline,
        heroTitle: record?.heroTitle ?? fallback.heroTitle,
        heroSubtitle: record?.heroSubtitle ?? fallback.heroSubtitle,
        about: record?.about ?? "",
        whatsapp: record?.whatsapp ?? "",
        email: record?.email ?? "",
        facebookUrl: record?.facebookUrl ?? "",
        instagramUrl: record?.instagramUrl ?? "",
        phone: record?.phone ?? "",
        address: record?.address ?? "",
        hours: record?.hours ?? "",
        currency: record?.currency ?? fallback.currency,
        exchangeRateCupPerUsd: record?.exchangeRateCupPerUsd ?? fallback.exchangeRateCupPerUsd,
        showUsdPrices: record?.showUsdPrices ?? fallback.showUsdPrices,
        timezone: record?.timezone ?? fallback.timezone,
        aiEnabled: record?.aiEnabled ?? fallback.aiEnabled,
        shortName: record?.shortName ?? "",
        businessDescription: record?.businessDescription ?? "",
        defaultHashtag: record?.defaultHashtag ?? "",
        heroBulletins: record?.heroBulletins ?? "",
        brandPrimary: fallback.brandPrimary,
        brandAccent: fallback.brandAccent,
        brandNavy: fallback.brandNavy,
        logoUrl: record?.logoUrl ?? null,
        logoPngUrl: record?.logoPngUrl ?? null,
        hasLogo: Boolean(record?.logoUrl),
        hasLogoPng: Boolean(record?.logoPngUrl),
      },
      defaults: {
        businessName: "Mycelium Electrónica",
        timezone: "America/Argentina/Buenos_Aires",
        brandPrimary: DEFAULT_BRANDING.primary,
        brandAccent: DEFAULT_BRANDING.accent,
        brandNavy: DEFAULT_BRANDING.navy,
      },
    });
  });
}

export async function POST(request: Request) {
  return handleApi(async () => {
    await requireStaffPermission(request, "SETTINGS_MANAGE");
    const { body, files } = await readMixedRequest(request);
    const get = (key: string) => trimmed(body[key]);

    const exchangeRate = Math.max(
      1,
      Math.trunc(Number(get("exchangeRateCupPerUsd")) || 1),
    );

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
        body,
        files,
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
        body,
        files,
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
      if (error instanceof SettingsError) throw ApiError.badRequest(error.message);
      console.error("[admin/settings] Logo upload failed", error);
      throw ApiError.badRequest("No se pudo subir el logo. Intenta de nuevo.");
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
      showUsdPrices: asBoolean(body.showUsdPrices, false),
      timezone: get("timezone") || "America/Argentina/Buenos_Aires",
      aiEnabled: asBoolean(body.aiEnabled, false),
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
      console.error("[admin/settings] Settings save failed", error);
      await Promise.all(
        [logo, logoPng]
          .filter((slot) => slot.uploadedNow && slot.publicId)
          .map((slot) => destroyImage(slot.publicId as string)),
      );
      throw ApiError.badRequest("No se pudieron guardar los ajustes. Intenta de nuevo.");
    }

    const staleIds = new Set(
      [logo.replacedPublicId, logoPng.replacedPublicId].filter(
        (id): id is string => Boolean(id),
      ),
    );
    staleIds.delete(logo.publicId ?? "");
    staleIds.delete(logoPng.publicId ?? "");
    await Promise.all([...staleIds].map((publicId) => destroyImage(publicId)));

    return apiJson({ message: "Ajustes guardados." });
  });
}
