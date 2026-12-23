/**
 * The Comparison evidence artboards of the Canvas viewer family: the shipped
 * evidence of a comparison, such as the stylesheet files that changed, in the
 * Changes tab of a changed entry, and the entries that no evidence puts in
 * Changes, whose Browse tab names no comparison.
 * `../../parts/destinations.ts` spreads them into `CANVAS_PAGES`, so Canvas
 * links reach them. Each key starts with `evidence`, so no key of another
 * state kind replaces one.
 */
export const EVIDENCE_PAGES = {
  evidenceStyles: "app/viewer/evidence/styles",
  evidenceStylesUnresolved: "app/viewer/evidence/styles/unresolved",
  evidenceStylesUnnamed: "app/viewer/evidence/styles/unnamed",
  evidenceStylesExcluded: "app/viewer/evidence/styles/excluded",
  evidenceUnchanged: "app/viewer/evidence/unchanged",
  evidenceUnchangedAction: "app/viewer/evidence/unchanged/action",
  evidencePage: "app/viewer/evidence/page",
  evidencePageInspect: "app/viewer/evidence/page/inspect",
  evidenceIgnored: "app/viewer/evidence/ignored",
} as const;

export type EvidenceDestination =
  (typeof EVIDENCE_PAGES)[keyof typeof EVIDENCE_PAGES];
