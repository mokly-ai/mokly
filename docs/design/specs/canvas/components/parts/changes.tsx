import type { ComponentProps } from "react";

import { mockLink } from "@mokly/mokly";

import type { EvidenceLink } from "../../../../../../packages/ui/src/comparison-evidence/comparison-evidence.js";
import { reasonEvidence } from "../../../parts/reason_sentences.js";
import { SCREEN_STYLE_COPY } from "../../../parts/stylesheet_evidence.js";
import {
  EntryChanges,
  EntryModes,
  WorkspaceDetails,
  setChips,
} from "../../parts/changes.js";
import type {
  CompareFrame,
  CompareMode,
} from "../../parts/changes_sketches.js";
import type { CanvasDestination } from "../../parts/destinations.js";
import { useOpeningFrame } from "../../parts/picked_frames.js";
import { actionSetFrames } from "../../parts/set_sketches.js";

import { EXPLORER_PAGES as E } from "./destinations.js";
import { compactFrames, screenFramePicks } from "./sketches.js";

/** The modes that the changed Default variant's artboards show. */
export type DefaultMode = Extract<
  CompareMode,
  "current" | "difference" | "overlay" | "side-by-side"
>;

/** The artboard of the changed Default variant in each mode that one shows. */
export const DEFAULT_MODES = {
  current: E.explorerCompareCurrent,
  "side-by-side": E.explorerCompareSide,
  overlay: E.explorerCompare,
  difference: E.explorerCompareDifference,
} as const satisfies Record<DefaultMode, CanvasDestination>;

/** The frame of the Action's set that Side by side compares on Default's page. */
export const DEFAULT_FRAME = "default-light";

/** The frame of the removed Compact that its comparison compares. */
export const COMPACT_FRAME = "compact-light";

/**
 * The changed Action, as a screen's comparison details link it: the link
 * opens the Action's changed Default variant on Browse, in Current.
 */
export function changedAction(): EvidenceLink[] {
  return [
    {
      href: mockLink(E.explorerCompareCurrent),
      key: "action",
      title: "Action",
    },
  ];
}

/** The compare mode that Browse shows, and what its comparison says. */
export interface SetComparison<Mode extends CompareMode> {
  mode: Mode;
  /** The outcome line of each compared frame, in a mode other than Current. */
  outcomes?: readonly string[] | undefined;
}

/**
 * The Changes section of the Action's saved variant Default: the compare
 * modes in the shown mode, and the comparison details, which list each
 * compared frame's outcome in a loaded comparison and name the saved variant,
 * whose saved props a loaded comparison finds unchanged. Side by side offers a chip for each frame
 * of the set, the own example's first, and compares Default · Light. No
 * artboard shows the set in Swipe or another frame's pair, so that mode and
 * those chips are pictures.
 */
export function DefaultChanges({ mode, outcomes }: SetComparison<DefaultMode>) {
  return (
    <EntryChanges
      modes={
        <EntryModes
          mode={mode}
          destinations={DEFAULT_MODES}
          {...(mode === "side-by-side"
            ? {
                frame: DEFAULT_FRAME,
                frames: setChips(actionSetFrames()),
                frameDestination: E.explorerCompareSide,
              }
            : {})}
        />
      }
      details={
        <WorkspaceDetails
          outcomes={outcomes}
          reasons={reasonEvidence(["material"])}
          savedVariant={{
            savedPropsUnchanged: mode !== "current",
            title: "Default",
          }}
        />
      }
    />
  );
}

/**
 * The Changes section of a screen that compares in Side by side: the compared
 * frame's chip, and the comparison details. No artboard shows the screen in
 * another mode or frame, so the other modes and chips are pictures.
 */
export function ScreenSideChanges({
  design,
  details,
  frame,
  initial,
}: {
  /** The artboard that renders the comparison. */
  design: CanvasDestination;
  details: ComponentProps<typeof WorkspaceDetails>;
  frame: CompareFrame;
  /** The panel opens scrolled to the section. */
  initial?: boolean | undefined;
}) {
  return (
    <EntryChanges
      initial={initial}
      modes={
        <EntryModes
          mode="side-by-side"
          destinations={{ "side-by-side": design }}
          frame={frame}
          frameDestination={design}
        />
      }
      details={<WorkspaceDetails {...details} />}
    />
  );
}

/**
 * What the comparison details of a screen say that the changed Action
 * affects: each compared frame's outcome, the changed Action, which opens its
 * own comparison, and the shared-impact sentence at the end.
 */
export function affectedDetails(
  outcomes: readonly string[],
): ComponentProps<typeof WorkspaceDetails> {
  return {
    changedComponents: changedAction(),
    outcomes,
    sharedImpact: SCREEN_STYLE_COPY.sharedImpact,
  };
}

/** The artboard of the removed Compact on Browse in each mode that one shows. */
export const COMPACT_MODES = {
  current: E.explorerRemovedBrowse,
  "side-by-side": E.explorerRemovedSide,
} as const satisfies Partial<Record<CompareMode, CanvasDestination>>;

/** The modes that the removed Compact's artboards show. */
export type CompactMode = keyof typeof COMPACT_MODES;

/**
 * The Changes section of the removed Compact: a removed component variant
 * stays eligible for comparison with a missing current side, so every mode is
 * offered, and its comparison falls back to Side by side. Only Compact's
 * frames compare, so Side by side offers their chips and compares Compact ·
 * Light, and the comparison details list the outcome of each. No artboard
 * shows Compact · Dark's pair, or another mode, which falls back to Side by
 * side, so those modes and that chip are pictures.
 */
export function RemovedChanges({ mode, outcomes }: SetComparison<CompactMode>) {
  return (
    <EntryChanges
      modes={
        <EntryModes
          mode={mode}
          destinations={COMPACT_MODES}
          {...(mode === "side-by-side"
            ? {
                frame: COMPACT_FRAME,
                frames: setChips(compactFrames()),
                frameDestination: E.explorerRemovedSide,
              }
            : {})}
        />
      }
      details={
        <WorkspaceDetails
          outcomes={outcomes}
          reasons={reasonEvidence(["removed"])}
          savedVariant={{ savedPropsUnchanged: false, title: "Compact" }}
        />
      }
    />
  );
}

/**
 * The frame that an affected screen's Side by side compares in a viewport:
 * Desktop · Light on a desktop, and on a phone the frame that the phone
 * opens the screen on.
 */
export function useAffectedFrame(viewport: "desktop" | "mobile"): CompareFrame {
  const opening = useOpeningFrame(screenFramePicks());
  return viewport === "desktop" ? "desktop-light" : opening;
}
