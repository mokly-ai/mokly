import type { ReactNode } from "react";

/**
 * The stand-in of `members-pane.test.ts`, which resolves `@firna/ui/modal` to
 * this module: the package modal frame portals from an effect, which a server
 * render never runs, so this frame draws its content in place.
 */
export function WebModalFrame({ children }: { children: ReactNode }) {
  return children;
}
