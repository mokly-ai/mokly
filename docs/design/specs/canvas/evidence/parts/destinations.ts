/**
 * The Comparison evidence artboards of the Canvas viewer family: the shipped
 * evidence of a comparison, such as the stylesheet files that changed, in the
 * Changes tab of a changed entry and in the Browse tab of an entry without it.
 * `../../parts/destinations.ts` spreads them into `CANVAS_PAGES`, so Canvas
 * links reach them. Each key starts with `evidence`, so no key of another
 * state kind replaces one.
 */
export const EVIDENCE_PAGES = {
  evidenceStyles: "viewer-design/canvas/evidence/styles",
  evidenceStylesUnresolved: "viewer-design/canvas/evidence/styles/unresolved",
  evidenceStylesUnnamed: "viewer-design/canvas/evidence/styles/unnamed",
  evidenceStylesExcluded: "viewer-design/canvas/evidence/styles/excluded",
  evidenceUnchanged: "viewer-design/canvas/evidence/unchanged",
  evidenceUnchangedAction: "viewer-design/canvas/evidence/unchanged/action",
  evidencePage: "viewer-design/canvas/evidence/page",
  evidencePageInspect: "viewer-design/canvas/evidence/page/inspect",
  evidenceIgnored: "viewer-design/canvas/evidence/ignored",
} as const;

export type EvidenceDestination =
  (typeof EVIDENCE_PAGES)[keyof typeof EVIDENCE_PAGES];
