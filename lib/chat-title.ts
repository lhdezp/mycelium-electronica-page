const THREAD_TITLE_MAX_LENGTH = 70;

export function threadTitle(text: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= THREAD_TITLE_MAX_LENGTH) return clean;
  return `${clean.slice(0, THREAD_TITLE_MAX_LENGTH - 1).trimEnd()}…`;
}
