const SESSION_START_KEY = "sv-session-start";

// In-memory fallback for browsers/contexts where sessionStorage access throws (Safari Private
// Browsing in some versions, strict cookie/storage blocking, sandboxed iframes, etc.) — this
// must never throw, since it's called on every message send to gate the rate limit; an
// uncaught exception here would silently break sending messages entirely for anyone affected.
let memoryStart: number | null = null;

/** Milliseconds since this browser tab's session began. Lazily initializes the session-start
 * timestamp on first call, so any feature can safely call this first without caring whether
 * another part of the app has already set it up. */
export function getSessionElapsedMs(): number {
  if (typeof window === "undefined") return 0;
  try {
    let start = Number(sessionStorage.getItem(SESSION_START_KEY));
    if (!start) {
      start = Date.now();
      sessionStorage.setItem(SESSION_START_KEY, String(start));
    }
    return Date.now() - start;
  } catch {
    if (memoryStart === null) memoryStart = Date.now();
    return Date.now() - memoryStart;
  }
}

export { SESSION_START_KEY };
