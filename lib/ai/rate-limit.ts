import "server-only";
import { db } from "@/lib/db";

export async function checkRateLimit(key: string, limit: number, windowMinutes: number) {
  const windowMs = windowMinutes * 60 * 1000;
  const now = Date.now();
  const windowStart = new Date(Math.floor(now / windowMs) * windowMs);

  const existing = await db.rateLimit.findUnique({ where: { key } });
  if (!existing || existing.windowStart.getTime() !== windowStart.getTime()) {
    await db.rateLimit.upsert({
      where: { key },
      update: { windowStart, count: 1 },
      create: { key, windowStart, count: 1 },
    });
    return { allowed: true, remaining: limit - 1 };
  }

  if (existing.count >= limit) {
    return { allowed: false, remaining: 0 };
  }

  await db.rateLimit.update({
    where: { key },
    data: { count: { increment: 1 } },
  });

  return { allowed: true, remaining: Math.max(0, limit - existing.count - 1) };
}

export function clientIp(request: Request) {
  const headers = request.headers;
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    "local"
  );
}
