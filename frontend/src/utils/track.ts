// Plausible custom events. The goal with the same name must also exist in
// the Plausible dashboard for the event to show up as a conversion.
export function track(event: string, props?: Record<string, string>): void {
  try {
    window.plausible?.(event, props ? { props } : undefined);
  } catch {
    // Analytics must never break the page.
  }
}
