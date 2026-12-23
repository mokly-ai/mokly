/**
 * The browser storage key that keeps the `id` of the operator's notice that
 * the reader closed, on this device only. A notice with another `id` shows
 * again.
 */
export const closedNoticeKey = "mokly.closed-notice";

/** The `id` of the notice that the reader closed in this browser, if any. */
export function readClosedNotice(): string | undefined {
  try {
    return globalThis.localStorage?.getItem(closedNoticeKey) ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * Keep the closed notice's `id`. Storage that refuses the write keeps the
 * notice closed on this page only.
 */
export function writeClosedNotice(id: string): void {
  try {
    globalThis.localStorage?.setItem(closedNoticeKey, id);
  } catch {
    return;
  }
}
