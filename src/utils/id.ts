let counter = 0;

export function createId(prefix: string): string {
  counter = (counter + 1) % 100000;
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${ts}_${rand}_${counter.toString(36)}`;
}
