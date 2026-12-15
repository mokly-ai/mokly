/**
 * The toggle handler of a fold whose host holds its open state. It calls the
 * host only when the fold's own disclosure moves away from the `open` that
 * the host gave it. A nested fold's toggle, which reaches each fold around
 * it, and the window's report of the host's own change then call nothing.
 */

import type { SyntheticEvent } from "react";

export function foldToggle(
  open: boolean,
  onOpenChange: ((open: boolean) => void) | undefined,
) {
  return (event: SyntheticEvent<HTMLDetailsElement>) => {
    if (event.currentTarget.open !== open)
      onOpenChange?.(event.currentTarget.open);
  };
}
