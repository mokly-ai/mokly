import type { ComponentProps } from "react";

import { mockLink } from "@mokly/mokly";

import type { EvidenceLink } from "../../../../../../packages/ui/src/comparison-evidence/comparison-evidence.js";
import { reasonEvidence } from "../../../parts/reason_sentences.js";
import { SCREEN_STYLE_COPY } from "../../../parts/stylesheet_evidence.js";
import {
  EntryChanges,
  EntryModes,
  WorkspaceDetails,
} from "../../parts/changes.js";
import type { CompareMode } from "../../parts/changes_sketches.js";
import type { CanvasDestination } from "../../parts/destinations.js";

import { EXPLORER_PAGES as E } from "./destinations.js";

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

/** The frame of the Action's set that a phone picks on Default's page. */
export const DEFAULT_FRAME = "default-light";

/** The frame of the removed Compact that a phone picks. */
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
 * whose saved props a loaded comparison finds unchanged. No artboard shows
 * the set in Swipe, so that mode is a picture.
 */
export function DefaultChanges({ mode, outcomes }: SetComparison<DefaultMode>) {
  return (
    <EntryChanges
      modes={<EntryModes mode={mode} destinations={DEFAULT_MODES} />}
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
 * The Changes section of a screen that compares in Side by side: the compare
 * modes, and the comparison details. No artboard shows the screen in another
 * mode, so the other modes are pictures.
 */
export function ScreenSideChanges({
  design,
  details,
  initial,
}: {
  /** The artboard that renders the comparison. */
  design: CanvasDestination;
  details: ComponentProps<typeof WorkspaceDetails>;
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
 * frames compare, and the comparison details list the outcome of each. No
 * artboard shows another mode, which falls back to Side by side, so those
 * modes are pictures.
 */
export function RemovedChanges({ mode, outcomes }: SetComparison<CompactMode>) {
  return (
    <EntryChanges
      modes={<EntryModes mode={mode} destinations={COMPACT_MODES} />}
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
