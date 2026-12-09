import type { ModelMessage } from "ai";

export const AGENT_HISTORY_LIMIT = 12;
export const AGENT_MESSAGE_MAX_LENGTH = 2000;

export function buildAgentMessages(
  history: { role: "USER" | "ASSISTANT"; content: string }[],
  prompt: string,
): ModelMessage[] {
  const recent = history.slice(-AGENT_HISTORY_LIMIT);
  const messages: ModelMessage[] = recent
    .filter((message) => message.content.trim().length > 0)
    .map((message) => ({
      role: message.role === "USER" ? "user" : "assistant",
      content: message.content.slice(0, AGENT_MESSAGE_MAX_LENGTH),
    }));

  messages.push({ role: "user", content: prompt });
  return messages;
}
