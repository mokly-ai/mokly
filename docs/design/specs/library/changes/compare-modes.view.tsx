import { mockLink } from "@mokly/mokly";

import {
  CompareModes,
  type CompareFrame,
  type CompareMode as PackageMode,
} from "../../../../../packages/ui/src/compare-modes/compare-modes.js";

import type { CompareModesProps } from "./compare-modes.js";

type CompareMode = CompareModesProps["mode"];

/** The package's name of each mode, and the mode of each package name. */
const PACKAGE_MODES = {
  current: "current",
  "side-by-side": "side",
  overlay: "overlay",
  difference: "difference",
  swipe: "swipe",
} as const satisfies Record<CompareMode, PackageMode>;
const MODES: Record<PackageMode, CompareMode> = {
  current: "current",
  side: "side-by-side",
  overlay: "overlay",
  difference: "difference",
  swipe: "swipe",
};

/**
 * A screen's frames, which Side by side compares unless the caller gives a
 * variant set's, as the canvas labels them.
 */
const SCREEN_FRAMES: readonly CompareFrame[] = [
  { key: "desktop-light", kind: "desktop", label: "Desktop · Light" },
  { key: "mobile-light", kind: "mobile", label: "Mobile · Light" },
  { key: "desktop-dark", kind: "desktop", label: "Desktop · Dark" },
  { key: "mobile-dark", kind: "mobile", label: "Mobile · Dark" },
];

/**
 * The shipped compare modes, drawn as a static depiction: one row of icons,
 * each named by its mode; in Side by side, the chips of the frames that it
 * can compare, a screen's four frames unless the caller gives a variant
 * set's; and in every mode other than Current, the Scroll together switch and
 * Refresh. A mode, and the compared frame's chip, link to the artboard that
 * shows them. A mode or a chip without an artboard is a picture of itself, as
 * Refresh is, and the switch is a native control.
 */
export function CompareModesView({
  destinations,
  frame,
  frameDestination,
  frames,
  mode,
  scrollTogether,
}: CompareModesProps) {
  return (
    <CompareModes
      frame={frame}
      frameHref={(key) =>
        key === frame && frameDestination !== undefined
          ? mockLink(frameDestination)
          : undefined
      }
      frames={
        frames === undefined
          ? SCREEN_FRAMES
          : frames.map(({ id, kind, label }) => ({ key: id, kind, label }))
      }
      interactive={false}
      loaded={mode !== "current"}
      mode={PACKAGE_MODES[mode]}
      modeHref={(shown) => {
        const to = destinations[MODES[shown]];
        return to === undefined ? undefined : mockLink(to);
      }}
      together={scrollTogether}
    />
  );
}
