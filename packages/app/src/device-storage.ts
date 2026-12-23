/**
 * This page's local storage, where the reader's preferences stay on this
 * device, or nothing where the browser refuses it. A browser that blocks
 * storage throws from `window.localStorage` itself, and a native bundle has no
 * window.
 */
export function deviceStorage(): Storage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
