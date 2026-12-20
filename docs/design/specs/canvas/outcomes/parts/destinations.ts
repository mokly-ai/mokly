/**
 * The Change outcomes artboards that this family adds beside the added entry:
 * the moved outcome, and a removed entry's previous version. The removed
 * screen keeps its states as saved variants: its Browse tab, a long screen,
 * the previous version loading and unavailable, and a viewport without a
 * previous view. The removed document keeps a long page, the loading and
 * unavailable states, and a light-only document. The removed screen variant
 * keeps its Browse tab. Each of the three also keeps its Browse tab while
 * the removed entry's detail loads and after its load failed.
 * `../../parts/destinations.ts` spreads them into `CANVAS_PAGES`, so Canvas
 * links reach them.
 */
export const OUTCOME_PAGES = {
  moved: "viewer-design/canvas/outcomes/moved",
  movedInspect: "viewer-design/canvas/outcomes/moved/inspect",
  removed: "viewer-design/canvas/outcomes/removed",
  removedInspect: "viewer-design/canvas/outcomes/removed/inspect",
  removedLong: "viewer-design/canvas/outcomes/removed/long",
  removedLoading: "viewer-design/canvas/outcomes/removed/loading",
  removedUnavailable: "viewer-design/canvas/outcomes/removed/unavailable",
  removedNoView: "viewer-design/canvas/outcomes/removed/no-view",
  removedInspectLoading:
    "viewer-design/canvas/outcomes/removed/inspect-loading",
  removedInspectUnavailable:
    "viewer-design/canvas/outcomes/removed/inspect-unavailable",
  removedDocument: "viewer-design/canvas/outcomes/removed-document",
  removedDocumentLong: "viewer-design/canvas/outcomes/removed-document/long",
  removedDocumentLoading:
    "viewer-design/canvas/outcomes/removed-document/loading",
  removedDocumentUnavailable:
    "viewer-design/canvas/outcomes/removed-document/unavailable",
  removedDocumentLightOnly:
    "viewer-design/canvas/outcomes/removed-document/light-only",
  removedDocumentInspectLoading:
    "viewer-design/canvas/outcomes/removed-document/inspect-loading",
  removedDocumentInspectUnavailable:
    "viewer-design/canvas/outcomes/removed-document/inspect-unavailable",
  removedVariant: "viewer-design/canvas/outcomes/removed-variant",
  removedVariantInspect:
    "viewer-design/canvas/outcomes/removed-variant/inspect",
  removedVariantInspectLoading:
    "viewer-design/canvas/outcomes/removed-variant/inspect-loading",
  removedVariantInspectUnavailable:
    "viewer-design/canvas/outcomes/removed-variant/inspect-unavailable",
} as const;

export type OutcomeDestination =
  (typeof OUTCOME_PAGES)[keyof typeof OUTCOME_PAGES];
