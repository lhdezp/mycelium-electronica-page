import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = await db.businessSettings.findUnique({
      where: { id: "singleton" },
      select: { aiEnabled: true },
    });

    if (settings && !settings.aiEnabled) {
      return NextResponse.json({ available: false, reason: "disabled" });
    }

    const configs = await db.aiProviderConfig.findMany({
      where: { isEnabled: true },
      select: { id: true, lastStatus: true, apiKeyCipher: true },
    });

    const usableConfig = configs.some(
      (config) =>
        Boolean(config.apiKeyCipher) &&
        config.lastStatus !== "INVALID_KEY" &&
        config.lastStatus !== "DISABLED",
    );

    const envKey =
      process.env.OPENAI_API_KEY ||
      process.env.OPENROUTER_API_KEY ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY;

    return NextResponse.json({ available: usableConfig || Boolean(envKey) });
  } catch {
    return NextResponse.json({ available: false, reason: "error" });
  }
}
