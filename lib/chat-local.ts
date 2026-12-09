let counter = 0;

/**
 * Stable-enough ids for optimistic chat bubbles. The server replaces these
 * with real ids as soon as the turn is persisted.
 */
export function localMessageMeta(prefix: string) {
  counter += 1;
  return {
    id: `${prefix}-${counter}`,
    createdAt: new Date().toISOString(),
  };
}
