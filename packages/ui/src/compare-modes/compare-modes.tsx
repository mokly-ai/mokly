/**
 * The compare modes of the Changes section: one row of icons in the order of
 * their keys, from Current to Swipe, and in every mode other than Current, the
 * Scroll together switch and, once a comparison loaded, Refresh. The host
 * holds the mode and the switch, and binds the keys, which the tooltips name.
 */

import type { KeyHints } from "../key-tooltip/key-tooltip.js";

import { CompareSync, type CompareSyncControl } from "./compare-sync.js";
import { ModeButton } from "./mode-button.js";

/** A comparison presentation: Current, or one of the four compare modes. */
export type CompareMode =
  "current" | "side" | "overlay" | "difference" | "swipe";

/** Every mode and its name, in the order of their keys: the first is key 1. */
export const COMPARE_MODES: readonly (readonly [
  mode: CompareMode,
  name: string,
])[] = [
  ["current", "Current"],
  ["side", "Side by side"],
  ["overlay", "Overlay"],
  ["difference", "Difference"],
  ["swipe", "Swipe"],
];

/** The controls that a host can give keys: each mode, and those of the sync row. */
export type CompareControl = CompareMode | CompareSyncControl;

export function CompareModes({
  interactive = true,
  keyHints,
  loaded,
  mode,
  modeHref,
  onMode,
  onRefresh,
  onTogether,
  together,
}: {
  /** The shown mode. */
  mode: CompareMode;
  onMode?: ((mode: CompareMode) => void) | undefined;
  /** The address that shows a mode; a mode with one is a link. */
  modeHref?: ((mode: CompareMode) => string | undefined) | undefined;
  /** Default true. `false` draws a mode without an address and Refresh as pictures. */
  interactive?: boolean | undefined;
  /** The keys of the modes, of Scroll together and of Refresh, which their tooltips name. */
  keyHints?: KeyHints<CompareControl> | undefined;
  /** Whether Scroll together is on. */
  together: boolean;
  onTogether?: ((on: boolean) => void) | undefined;
  /** Whether a comparison loaded, which shows Refresh. */
  loaded: boolean;
  onRefresh?: (() => void) | undefined;
}) {
  return (
    <div className="mbk-compare-modes mbk-reset">
      <div
        aria-label="Comparison mode"
        className="mbk-compare-row mbk-reset"
        role="group"
      >
        {COMPARE_MODES.map(([value, name]) => (
          <ModeButton
            href={modeHref?.(value)}
            interactive={interactive}
            key={value}
            keyHints={keyHints}
            mode={value}
            name={name}
            onMode={onMode}
            shown={value === mode}
          />
        ))}
      </div>
      {mode === "current" ? null : (
        <CompareSync
          interactive={interactive}
          keyHints={keyHints}
          loaded={loaded}
          onRefresh={onRefresh}
          onTogether={onTogether}
          together={together}
        />
      )}
    </div>
  );
}
