/**
 * Generates collision-resistant string IDs without relying on browser/Node globals.
 */
export function createId(prefix: string): string {
  const timestamp = Date.now().toString(36);
  const randA = Math.floor(Math.random() * 0xffffffff)
    .toString(36)
    .padStart(6, '0');
  const randB = Math.floor(Math.random() * 0xffffffff)
    .toString(36)
    .padStart(6, '0');
  return `${prefix}_${timestamp}_${randA}${randB}`;
}

export function createIdempotencyKey(action: string): string {
  return createId(`idem_${action}`);
}
