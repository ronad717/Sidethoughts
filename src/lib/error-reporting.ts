// Client-side error reporting. This used to forward errors to window.__lovableEvents, an API
// that only exists inside Lovable's own hosted preview iframe — outside of it, every call was a
// silent no-op, so no errors were ever actually being reported anywhere. This logs to the
// console instead, which shows up in the browser devtools locally and, for SSR errors, in your
// hosting provider's function logs (e.g. Vercel's). Swap the body for a real error-tracking
// service (Sentry, etc.) if you want one.
export function reportClientError(error: unknown, context: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  // eslint-disable-next-line no-console
  console.error("[error]", error, { route: window.location.pathname, ...context });
}
