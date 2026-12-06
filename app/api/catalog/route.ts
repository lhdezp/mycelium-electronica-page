import { getPublicCatalog } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const catalog = await getPublicCatalog();
    return Response.json(catalog, {
      headers: {
        // Browsers may keep a copy; the service worker uses it as offline fallback.
        "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=86400",
      },
    });
  } catch {
    return Response.json(
      { error: "No pudimos cargar el catálogo." },
      { status: 500 },
    );
  }
}
