/**
 * The compare modes of the Changes tab: a tile for each offered mode in the
 * order of their keys, Current across the row above the four comparisons;
 * in Side by side, the chips of the frames that it can compare; and in every
 * mode other than Current, the Scroll together switch and, once a comparison
 * loaded, Refresh. The host holds the mode, the compared frame, and the
 * switch, and binds the keys. While single-key shortcuts are off, the tiles
 * dim their keys and name no shortcut.
 */

import type { KeyHints } from "../key-tooltip/key-tooltip.js";

import { CompareSync, type CompareSyncControl } from "./compare-sync.js";
import { FrameChips } from "./frame-chips.js";
import { ModeTile } from "./mode-tile.js";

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

/** A frame that Side by side can compare, as its chip names it. */
export interface CompareFrame {
  /** The frame's stable key, which `frame` and `onFrame` use. */
  key: string;
  /** The chip's text, such as `Desktop · Light`. */
  label: string;
  /** The glyph before the text. */
  kind: "desktop" | "mobile" | "component";
}

/**
 * The key of each mode is its place in `COMPARE_MODES`, so Current keeps key 1
 * when it is the only tile.
 */
export function CompareModes({
  comparable,
  frame,
  frameHref,
  frames = [],
  interactive = true,
  keyHints,
  loaded,
  mode,
  modeHref,
  onFrame,
  onMode,
  onRefresh,
  onTogether,
  together,
}: {
  /** The shown mode. */
  mode: CompareMode;
  /** Whether the entry offers every mode; an added entry offers Current alone. */
  comparable: boolean;
  onMode?: ((mode: CompareMode) => void) | undefined;
  /** The address that shows a mode; a mode with one is a link. */
  modeHref?: ((mode: CompareMode) => string | undefined) | undefined;
  /** Default true. `false` draws a mode without an address as inert text and Refresh as a picture. */
  interactive?: boolean | undefined;
  /**
   * The keys of Scroll together and Refresh, which their tooltips name, and
   * whether single-key shortcuts are on; off dims the tiles' keys, and no
   * control names a key that then does not act.
   */
  keyHints?: KeyHints<CompareSyncControl> | undefined;
  /** The frames that Side by side can compare, one chip each. */
  frames?: readonly CompareFrame[] | undefined;
  /** The key of the compared frame. */
  frame?: string | undefined;
  onFrame?: ((key: string) => void) | undefined;
  /** The address that shows a frame's comparison; a chip with one is a link. */
  frameHref?: ((key: string) => string | undefined) | undefined;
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
        className="mbk-compare-tiles mbk-reset"
        role="group"
      >
        {COMPARE_MODES.map(([value, name], index) =>
          comparable || value === "current" ? (
            <ModeTile
              href={modeHref?.(value)}
              interactive={interactive}
              key={value}
              mode={value}
              name={name}
              onMode={onMode}
              platform={keyHints?.platform ?? "apple"}
              shortcut={String(index + 1)}
              shown={value === mode}
              singleKeys={keyHints?.singleKeys ?? true}
            />
          ) : null,
        )}
      </div>
      {mode === "side" && frames.length > 0 ? (
        <FrameChips
          frame={frame}
          frameHref={frameHref}
          frames={frames}
          interactive={interactive}
          onFrame={onFrame}
        />
      ) : null}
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
