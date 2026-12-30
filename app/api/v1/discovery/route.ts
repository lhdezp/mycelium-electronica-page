import { absoluteAssetUrl as absoluteUrl } from "@/lib/api/v1/assets";
import { apiJson, handleApi } from "@/lib/api/v1/http";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  MOBILE_API_VERSION,
  REFRESH_TOKEN_TTL_DAYS,
  getMinAppVersion,
} from "@/lib/mobile-auth/config";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/**
 * Public discovery endpoint. The mobile app calls it before saving a
 * connection to show the business identity, check API compatibility and
 * decide which features are available.
 */
export async function GET(request: Request) {
  return handleApi(async () => {
    const settings = await getSettings();
    const origin = new URL(request.url).origin;

    return apiJson({
      apiVersion: MOBILE_API_VERSION,
      minAppVersion: getMinAppVersion(),
      business: {
        name: settings.businessName,
        shortName: settings.shortName,
        tagline: settings.tagline,
        description: settings.businessDescription,
        heroTitle: settings.heroTitle,
        heroSubtitle: settings.heroSubtitle,
        about: settings.about,
        heroBulletins: settings.heroBulletins,
        logoUrl: absoluteUrl(settings.logoUrl, origin),
        logoPngUrl: absoluteUrl(settings.logoPngUrl, origin),
        whatsapp: settings.whatsapp,
        email: settings.email,
        phone: settings.phone,
        address: settings.address,
        hours: settings.hours,
        facebookUrl: settings.facebookUrl || null,
        instagramUrl: settings.instagramUrl,
        currency: settings.currency,
        exchangeRateCupPerUsd: settings.exchangeRateCupPerUsd,
        showUsdPrices: settings.showUsdPrices,
        timezone: settings.timezone,
      },
      branding: {
        primary: settings.brandPrimary,
        accent: settings.brandAccent,
        navy: settings.brandNavy,
      },
      features: {
        publicCatalog: true,
        cartValidation: true,
        whatsappCheckout: Boolean(settings.whatsapp),
        aiChat: settings.aiEnabled,
        staff: true,
        offlineSync: true,
      },
      auth: {
        type: "bearer",
        accessTokenTtlSeconds: ACCESS_TOKEN_TTL_SECONDS,
        refreshTokenTtlDays: REFRESH_TOKEN_TTL_DAYS,
      },
    });
  });
}
