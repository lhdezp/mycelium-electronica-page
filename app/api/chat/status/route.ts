import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = await getSettings();
    if (!settings.aiEnabled) {
      return NextResponse.json({ available: false, reason: "disabled" });
    }

    const usableConfigs = await db.aiProviderConfig.count({
      where: {
        isEnabled: true,
        apiKeyCipher: { not: null },
        lastStatus: { notIn: ["INVALID_KEY", "DISABLED"] },
        models: { some: { capability: "TEXT" } },
      },
    });

    return NextResponse.json({ available: usableConfigs > 0 });
  } catch {
    return NextResponse.json({ available: false, reason: "error" });
  }
}
