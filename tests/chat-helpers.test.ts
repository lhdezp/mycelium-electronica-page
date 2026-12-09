import { describe, expect, it } from "vitest";
import { threadTitle } from "@/lib/chat-title";
import {
  AGENT_HISTORY_LIMIT,
  AGENT_MESSAGE_MAX_LENGTH,
  buildAgentMessages,
} from "@/lib/agent/history";
import { cleanImagePrompt, fallbackImagePrompt } from "@/lib/ai/image-prompt";

describe("threadTitle", () => {
  it("collapses whitespace and trims the first message", () => {
    expect(threadTitle("  Sube   el precio\n del SSD  ")).toBe("Sube el precio del SSD");
  });

  it("truncates long titles without exceeding the limit", () => {
    const title = threadTitle("a".repeat(200));
    expect(title.length).toBeLessThanOrEqual(70);
    expect(title.endsWith("…")).toBe(true);
  });
});

describe("buildAgentMessages", () => {
  it("maps stored roles and appends the new user prompt", () => {
    const messages = buildAgentMessages(
      [
        { role: "USER", content: "Hola" },
        { role: "ASSISTANT", content: "¿Qué cambio necesitas?" },
      ],
      "Sube el precio del SSD",
    );

    expect(messages).toEqual([
      { role: "user", content: "Hola" },
      { role: "assistant", content: "¿Qué cambio necesitas?" },
      { role: "user", content: "Sube el precio del SSD" },
    ]);
  });

  it("keeps only the most recent messages", () => {
    const history = Array.from({ length: AGENT_HISTORY_LIMIT + 5 }, (_, index) => ({
      role: index % 2 === 0 ? ("USER" as const) : ("ASSISTANT" as const),
      content: `mensaje ${index}`,
    }));

    const messages = buildAgentMessages(history, "nuevo pedido");

    expect(messages).toHaveLength(AGENT_HISTORY_LIMIT + 1);
    expect(messages[0]).toEqual({
      role: "assistant",
      content: `mensaje ${history.length - AGENT_HISTORY_LIMIT}`,
    });
    expect(messages[messages.length - 1]).toEqual({ role: "user", content: "nuevo pedido" });
  });

  it("drops blank messages and caps long content", () => {
    const messages = buildAgentMessages(
      [
        { role: "USER", content: "   " },
        { role: "ASSISTANT", content: "b".repeat(AGENT_MESSAGE_MAX_LENGTH + 50) },
      ],
      "ok",
    );

    expect(messages).toHaveLength(2);
    expect(messages[0].content).toHaveLength(AGENT_MESSAGE_MAX_LENGTH);
  });
});

describe("image prompt helpers", () => {
  it("builds a fallback prompt from the previous prompt and the adjustment", () => {
    expect(fallbackImagePrompt("SSD sobre fondo azul", "hazla más oscura")).toBe(
      "SSD sobre fondo azul. Ajuste solicitado: hazla más oscura",
    );
  });

  it("cleans quotes, whitespace and respects the max length", () => {
    expect(cleanImagePrompt('  "fondo   azul"  ')).toBe("fondo azul");
    expect(cleanImagePrompt("x".repeat(4000))).toHaveLength(1800);
  });
});
