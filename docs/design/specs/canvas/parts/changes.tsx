import type { ComponentProps, ReactNode } from "react";

import { changesSection } from "../../library/changes/changes-section.js";
import { compareModes } from "../../library/changes/compare-modes.js";
import { ComparisonFold } from "../../library/changes/comparison_fold.js";
import { optional, useDesignInstance } from "../../library/composition.js";
import { useArtboard } from "../../parts/design_navigation.js";
import { reasonEvidence } from "../../parts/reason_sentences.js";

import type { CompareFrame, CompareMode } from "./changes_sketches.js";
import {
  CANVAS_PAGES as C,
  WELCOME_MODES,
  type CanvasDestination,
} from "./destinations.js";
import type { CanvasFrameSpec } from "./frames.js";

/**
 * The content of Welcome that the example excludes from comparisons, its
 * navigation. The comparison details of a Welcome that differs name it.
 */
export const WELCOME_EXCLUDED_CONTENT = ["example-nav"];

/**
 * The Changes section of Browse, directly below the entry's head: the
 * compare modes, then the comparison details. An entry with a version before
 * and a current version has both; a page has the details alone, and a use
 * case its changed steps. An entry that the branch added, a screen or a
 * document that it removed, and an entry without a comparison have no
 * section. The host's own content, such as the cloud's check, stands under
 * the heading; the open-source panel leaves that place empty.
 */
export function EntryChanges({
  details,
  initial = false,
  modes,
}: {
  details: ReactNode;
  /** The panel opens scrolled to the section. */
  initial?: boolean | undefined;
  modes?: ReactNode;
}) {
  const section = (
    <changesSection.Component
      moklyInstance={useDesignInstance("changes")}
      details={details}
      {...(modes === undefined ? {} : { modes })}
    />
  );
  return initial ? <div className="cv-initial">{section}</div> : section;
}

/** The compare modes of an entry, in the mode that its artboard shows. */
export function EntryModes(
  props: Omit<
    ComponentProps<typeof compareModes.Component>,
    "moklyInstance" | "scrollTogether"
  >,
) {
  return (
    <compareModes.Component
      {...props}
      moklyInstance={useDesignInstance("modes")}
      scrollTogether
    />
  );
}

/**
 * The comparison details of a workspace, in their fold: the outcome line of
 * each compared frame, the previous path of a moved entry, one sentence for
 * each reason, each changed file with its outcomes, and the content that the
 * comparison leaves out.
 */
export function WorkspaceDetails(
  props: Omit<ComponentProps<typeof ComparisonFold>, "mark">,
) {
  return <ComparisonFold {...props} mark="data-workspace-evidence" />;
}

/**
 * A variant set's frames as Side by side's chips: each frame by its label,
 * its saved variant or the component's title for its own example, and its
 * scheme, with the component glyph.
 */
export function setChips(frames: readonly CanvasFrameSpec[]) {
  return frames.map(({ id, label }) => ({
    id,
    kind: "component" as const,
    label,
  }));
}

/** The comparison that Browse shows of a screen: its mode, and what it says. */
export interface ScreenComparison {
  /** The artboards of the other modes, where the state has some. */
  destinations?: Partial<Record<CompareMode, CanvasDestination>> | undefined;
  /** The compared frame, in Side by side. */
  frame?: CompareFrame | undefined;
  mode: CompareMode;
  /** The outcome line of each compared frame, in a mode other than Current. */
  outcomes?: readonly string[] | undefined;
}

/**
 * The Changes section of Welcome, which the canonical branch changed: the
 * compare modes in the shown mode, Current by default, with the compared
 * frame of Side by side; and the comparison details, which list each
 * compared frame's outcome in a loaded comparison and end with Welcome's
 * excluded content. The shown mode opens the artboard that renders it, and
 * every other mode opens Welcome in that mode, unless the state names other
 * artboards.
 */
export function WelcomeChanges({
  destinations = WELCOME_MODES,
  frame,
  mode = "current",
  outcomes,
}: Partial<ScreenComparison>) {
  const design = useArtboard();
  return (
    <EntryChanges
      modes={
        <EntryModes
          mode={mode}
          destinations={{
            ...destinations,
            ...optional(mode, design),
          }}
          {...optional("frame", frame)}
          {...optional(
            "frameDestination",
            frame === undefined ? undefined : C.changesSide,
          )}
        />
      }
      details={
        <WorkspaceDetails
          ignored={WELCOME_EXCLUDED_CONTENT}
          outcomes={outcomes}
          reasons={reasonEvidence(["material"])}
        />
      }
    />
  );
}
