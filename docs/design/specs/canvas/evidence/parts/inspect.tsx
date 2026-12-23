import { ComparisonEvidence } from "../../../../../../packages/ui/src/comparison-evidence/comparison-evidence.js";
import { SUBJECTS, type ScreenSubject } from "../../../parts/subjects.js";
import type { CanvasEntry } from "../../parts/entries.js";
import { InspectFrames, InspectHead } from "../../parts/inspect.js";
import { SubjectRows } from "../../parts/inspect_entries.js";
import { TourUsedBy } from "../../parts/inspect_used_by.js";
import { InspectVariants } from "../../parts/inspect_variants.js";

import { EVIDENCE_ENTRIES } from "./branches.js";
import {
  EXCLUDED_ONLY_STYLES,
  IGNORED_CONTENT,
  type EvidenceFacts,
} from "./evidence.js";

/**
 * The comparison evidence that an entry without Changes keeps in Browse,
 * right after the head, as the shipped evidence draws it. No Compared rail
 * names the base in Browse, so the evidence keeps its branch-point
 * sentence. The panel opens at its top, so the head and the evidence show
 * together.
 */
export function InspectEvidence({ facts }: { facts: EvidenceFacts }) {
  return (
    <div className="cv-sec cv-evidence">
      <ComparisonEvidence
        base="origin/main"
        mark="data-workspace-evidence"
        {...facts}
      />
    </div>
  );
}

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
 * Browse for a screen without Changes: its head, then the comparison
 * evidence that it keeps, then its variants, its frames, and the use case
 * that shows it, if any.
 */
function ScreenEvidenceBrowse({
  entry,
  facts,
  subject: id,
  variants,
}: {
  entry: CanvasEntry;
  facts: EvidenceFacts;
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
      <InspectEvidence facts={facts} />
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
 * whose changed styles apply nowhere on it, so it keeps that evidence, which
 * ends with the line of a screen without changes.
 */
export function ExcludedOnlyBrowse() {
  return (
    <ScreenEvidenceBrowse
      entry={EVIDENCE_ENTRIES.details}
      facts={EXCLUDED_ONLY_STYLES}
      subject="details"
      variants={["Details"]}
    />
  );
}

/**
 * Browse for Welcome on the excluded content branch: its only differences
 * lie in its navigation, which the comparison leaves out, so it keeps that
 * evidence and the line of a screen without changes.
 */
export function IgnoredBrowse() {
  return (
    <ScreenEvidenceBrowse
      entry={EVIDENCE_ENTRIES.welcome}
      facts={IGNORED_CONTENT}
      subject="welcome"
      variants={["Welcome", "Empty workspace", "Save failed"]}
    />
  );
}
