// The desktop shell compiles this module into its own bundle and reads the
// main frame's address with it, so it imports nothing.

const root = "/local";
const prefix = root + "/";

/** Whether this path belongs to the app's local routes. */
export function isLocalAddress(pathname: string): boolean {
  return pathname === root || pathname.startsWith(prefix);
}

/** Whether a value is a checkout identity: 16 lowercase hex digits. */
export function isCheckoutId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{16}$/.test(value);
}

/**
 * The checkout that a path opens, only for exactly `/local/{checkoutId}`. The
 * app route and the shell's shown checkout both read the address with it.
 */
export function localCheckoutId(pathname: string): string | null {
  if (!pathname.startsWith(prefix)) return null;
  const id = pathname.slice(prefix.length);
  return isCheckoutId(id) ? id : null;
}

/** The address that opens a checkout. */
export function localPath(checkoutId: string): string {
  return prefix + checkoutId;
}
