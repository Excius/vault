import { Href, router } from 'expo-router';

const NAV_LOCK_MS = 500;
let lastNavTimestamp = 0;

/**
 * Prevents rapid double/multi-taps from pushing duplicate screens onto the
 * navigation stack. Uses a global cooldown slightly longer than screen transitions.
 */
export function safePush(href: Href): void {
  const now = Date.now();
  if (now - lastNavTimestamp < NAV_LOCK_MS) return;
  lastNavTimestamp = now;
  router.push(href);
}
