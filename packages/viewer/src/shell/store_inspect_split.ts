/**
 * Inspect's split between the Layers tree and the details, which the shell
 * keeps as it keeps the catalogue's width: a standalone shell stores the
 * reader's share for its origin and reads it before its first render, a
 * double click on the separator forgets it, and an embedded shell keeps the
 * share while it stays mounted. The share is the fraction of the panel's
 * body that the tree may take, so a kept split follows the window's height.
 */

import type { Dispatch, SetStateAction } from "react";

import type { ShellStore } from "./store_context.js";
import type { ShellState } from "./store_state.js";
import { forget, persist } from "./store_storage.js";

/** The origin's key of the stored share. */
export const INSPECT_SPLIT_STORAGE_KEY = "mokly:inspect-split:v1";

/** A share from 0 to 1, to the thousandth. */
function boundedShare(value: number): number {
  return Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000;
}

/**
 * The stored share, or none when it is absent or is no share above 0 and up
 * to 1.
 */
export function storedInspectShare(value: string | null): number | undefined {
  if (value === null || value.trim() === "") return undefined;
  const share = Number(value);
  return Number.isFinite(share) && share > 0 && share <= 1
    ? boundedShare(share)
    : undefined;
}

/** The store's actions of the split. */
export function inspectSplitActions(input: {
  embedded: boolean;
  setState: Dispatch<SetStateAction<ShellState>>;
}): Pick<
  ShellStore,
  "persistInspectShare" | "resetInspectShare" | "setInspectShare"
> {
  return {
    persistInspectShare(value) {
      if (!input.embedded)
        persist(INSPECT_SPLIT_STORAGE_KEY, String(boundedShare(value)));
    },
    resetInspectShare() {
      if (!input.embedded) forget(INSPECT_SPLIT_STORAGE_KEY);
      input.setState((current) =>
        current.inspectShare === undefined
          ? current
          : { ...current, inspectShare: undefined },
      );
    },
    setInspectShare(value) {
      const inspectShare = boundedShare(value);
      input.setState((current) =>
        current.inspectShare === inspectShare
          ? current
          : { ...current, inspectShare },
      );
    },
  };
}
