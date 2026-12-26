import { SUBJECTS, type ScreenSubject } from "../../../parts/subjects.js";
import type { CanvasEntry } from "../../parts/entries.js";
import { InspectFrames, InspectHead } from "../../parts/inspect.js";
import { SubjectRows } from "../../parts/inspect_entries.js";
import { TourUsedBy } from "../../parts/inspect_used_by.js";
import { InspectVariants } from "../../parts/inspect_variants.js";

import { EVIDENCE_ENTRIES } from "./branches.js";

/** A screen's four frames in the Frames filter, with Highlight components off. */
const SCREEN_FRAMES = {
  viewports: true,
  mobile: true,
  desktop: true,
  light: true,
  dark: true,
  highlight: false,
} as const;

/**
 * Browse for a screen without a Changes section: its head, then its variants, its
 * frames, and the use case that shows it, if any.
 */
function ScreenBrowse({
  entry,
  subject: id,
  variants,
}: {
  entry: CanvasEntry;
  subject: ScreenSubject;
  /** The screen's saved variants, the shown one first. */
  variants: readonly string[];
}) {
  const subject = SUBJECTS[id];
  return (
    <>
      <InspectHead
        description={subject.description}
        entry={entry}
        rows={<SubjectRows subject={id} />}
        source={subject.source}
      />
      <InspectVariants
        variants={variants.map((label, index) => ({
          label,
          current: index === 0,
        }))}
      />
      <InspectFrames count={4} filter={SCREEN_FRAMES} />
      {subject.tour ? <TourUsedBy /> : null}
    </>
  );
}

/**
 * Browse for Details on the styles branch: it links only the stylesheet
 * whose changed styles apply nowhere on it, so Browse has no
 * Changes section.
 */
export function ExcludedOnlyBrowse() {
  return (
    <ScreenBrowse
      entry={EVIDENCE_ENTRIES.details}
      subject="details"
      variants={["Details"]}
    />
  );
}

/**
 * Browse for Welcome on the excluded content branch: its only differences
 * lie in its navigation, which the comparison leaves out, so Browse has no
 * Changes section.
 */
export function IgnoredBrowse() {
  return (
    <ScreenBrowse
      entry={EVIDENCE_ENTRIES.welcome}
      subject="welcome"
      variants={["Welcome", "Empty workspace", "Save failed"]}
    />
  );
}
