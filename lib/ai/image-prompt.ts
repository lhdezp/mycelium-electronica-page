export const IMAGE_PROMPT_MAX_LENGTH = 1800;

export function cleanImagePrompt(value: string) {
  return value
    .replace(/^[\s"'`]+|[\s"'`]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, IMAGE_PROMPT_MAX_LENGTH);
}

export function fallbackImagePrompt(previousPrompt: string, instruction: string) {
  return cleanImagePrompt(`${previousPrompt}. Ajuste solicitado: ${instruction}`);
}
