import { mockLink } from "@mokly/mokly";

import {
  CompareModes,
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
 * The shipped compare modes, drawn as a static depiction: one row of icons,
 * each named by its mode, and in every mode other than Current, the Scroll
 * together switch and Refresh. A mode links to the artboard that shows it. A
 * mode without an artboard is a picture of itself, as Refresh is, and the
 * switch is a native control.
 */
export function CompareModesView({
  destinations,
  mode,
  scrollTogether,
}: CompareModesProps) {
  return (
    <CompareModes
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
