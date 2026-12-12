/**
 * The right panel's width, which the shell keeps as it keeps the catalogue's:
 * a standalone shell stores the reader's width for its origin and reads it
 * before its first render, a double click on the separator forgets it, and
 * an embedded shell keeps the width while it stays mounted. The width stays
 * between 240px and 480px. The panel shows it within half the shell's width,
 * and a narrower shell keeps the chosen width for when it widens again.
 */

import type { Dispatch, MutableRefObject, SetStateAction } from "react";

import type { ShellStore } from "./store_context.js";
import type { ShellState } from "./store_state.js";
import { forget, persist } from "./store_storage.js";

/** The origin's key of the stored width. */
export const PANEL_WIDTH_STORAGE_KEY = "mokly:panel-width:v1";

/** The bounds of the right panel's width, in pixels. */
export const PANEL_WIDTH = { maximum: 480, minimum: 240 } as const;

/** The widest panel in a shell of a width: up to 480px, and half the shell. */
export function panelMaximumFor(shellWidth: number): number {
  return Math.max(
    PANEL_WIDTH.minimum,
    Math.min(PANEL_WIDTH.maximum, Math.floor(shellWidth / 2)),
  );
}

/** A width within the panel's bounds, to the whole pixel. */
function boundedWidth(value: number, maximum: number): number {
  return Math.round(Math.max(PANEL_WIDTH.minimum, Math.min(maximum, value)));
}

/**
 * The width that a request keeps: the requested width within the shown
 * bound, or the chosen width when the request reaches the bound and the
 * chosen width is wider, so a temporary bound never replaces the choice.
 */
function keptWidth(
  chosen: number | undefined,
  requested: number,
  maximum: number,
): number {
  const bounded = boundedWidth(requested, maximum);
  return chosen !== undefined && bounded >= maximum && chosen > bounded
    ? chosen
    : bounded;
}

/**
 * The stored width within the panel's range, or none when it is absent or
 * is not a number. The shell's width bounds only the width that shows.
 */
export function storedPanelWidth(value: string | null): number | undefined {
  if (value === null || value.trim() === "") return undefined;
  const width = Number(value);
  return Number.isFinite(width)
    ? boundedWidth(width, PANEL_WIDTH.maximum)
    : undefined;
}

/** The store's actions of the right panel's width. */
export function panelWidthActions(input: {
  embedded: boolean;
  setState: Dispatch<SetStateAction<ShellState>>;
  stateRef: MutableRefObject<ShellState>;
}): Pick<
  ShellStore,
  "persistPanelWidth" | "resetPanelWidth" | "setPanelMaximum" | "setPanelWidth"
> {
  return {
    persistPanelWidth(value) {
      if (input.embedded) return;
      const { panelMaximum, panelWidth } = input.stateRef.current;
      persist(
        PANEL_WIDTH_STORAGE_KEY,
        String(keptWidth(panelWidth, value, panelMaximum)),
      );
    },
    resetPanelWidth() {
      if (!input.embedded) forget(PANEL_WIDTH_STORAGE_KEY);
      input.setState((current) =>
        current.panelWidth === undefined
          ? current
          : { ...current, panelWidth: undefined },
      );
    },
    // The chosen width stays, and the panel shows it within the new bound.
    setPanelMaximum(value) {
      input.setState((current) =>
        current.panelMaximum === value
          ? current
          : { ...current, panelMaximum: value },
      );
    },
    setPanelWidth(value) {
      input.setState((current) => {
        const panelWidth = keptWidth(
          current.panelWidth,
          value,
          current.panelMaximum,
        );
        return current.panelWidth === panelWidth
          ? current
          : { ...current, panelWidth };
      });
    },
  };
}
