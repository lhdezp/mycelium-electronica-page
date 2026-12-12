/**
 * Brand logo URL helpers.
 *
 * Cloudinary can deliver a PNG version of any uploaded logo, sized and padded
 * on demand. That keeps a single raster upload enough for favicons, Apple touch
 * icons, PWA icons and social previews, which do not accept SVG.
 */

export const BRAND_BACKGROUND = "0c2235"; // --color-brand-navy

const CLOUDINARY_UPLOAD =
  /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?:(v\d+)\/)?(.+)$/;

function withTransformation(url: string, transformation: string) {
  const match = url.match(CLOUDINARY_UPLOAD);
  if (!match) return url;
  const [, base, version, rest] = match;
  return `${base}${transformation}/${version ? `${version}/` : ""}${rest}`;
}

/** Square PNG icon (favicon, Apple touch, PWA "any" icons). */
export function brandIconUrl(url: string, size: number, brandBackground = false) {
  const background = brandBackground ? `,b_rgb:${BRAND_BACKGROUND}` : "";
  return withTransformation(
    url,
    `c_pad,w_${size},h_${size}${background},f_png,q_auto`,
  );
}

/** Square PNG icon with the logo inside the safe area for maskable icons. */
export function brandMaskableUrl(url: string, size = 512) {
  const safe = Math.round(size * 0.8);
  return withTransformation(
    url,
    `c_pad,w_${safe},h_${safe},b_rgb:${BRAND_BACKGROUND}/c_pad,w_${size},h_${size},b_rgb:${BRAND_BACKGROUND},f_png,q_auto`,
  );
}

/** 1200×630 social card with the logo centered over the brand color. */
export function brandSocialUrl(url: string, width = 1200, height = 630) {
  return withTransformation(
    url,
    `c_pad,w_${width},h_${height},b_rgb:${BRAND_BACKGROUND},f_png,q_auto`,
  );
}

export function isSvgUrl(url: string) {
  return url.toLowerCase().endsWith(".svg");
}
