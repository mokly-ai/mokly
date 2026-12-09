/**
 * The origin's stored preferences of a standalone shell. A blocked or full
 * store is a preference that the shell does not keep, never a failure.
 */

/** Keep a preference for the origin. */
export function persist(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    return;
  }
}

/** Forget a preference of the origin. */
export function forget(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    return;
  }
}
