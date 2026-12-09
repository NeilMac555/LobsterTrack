// Affiliate links look like steamwatch.io/pro?ref=name. The name is kept
// for 30 days and sent along when a checkout starts, so the sale is tagged
// to that affiliate in Stripe.
import { track } from './track';

const KEY = 'sw_affiliate';
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const VALID = /^[a-z0-9][a-z0-9_-]{1,31}$/;

/** Run once on page load: remember a ?ref= value if there is one. */
export function captureAffiliateRef(): void {
  try {
    const raw = new URLSearchParams(window.location.search).get('ref');
    if (!raw) return;
    const ref = raw.trim().toLowerCase();
    if (!VALID.test(ref)) return;
    localStorage.setItem(KEY, JSON.stringify({ ref, at: Date.now() }));
    track('Affiliate Visit', { ref });
  } catch {
    // Storage blocked: the visit simply goes untagged.
  }
}

/** The remembered affiliate, or undefined if none or older than 30 days. */
export function getAffiliateRef(): string | undefined {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!stored || typeof stored.ref !== 'string' || !VALID.test(stored.ref)) return undefined;
    if (Date.now() - Number(stored.at) > MAX_AGE_MS) {
      localStorage.removeItem(KEY);
      return undefined;
    }
    return stored.ref;
  } catch {
    return undefined;
  }
}
