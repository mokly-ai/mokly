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
  moved: "app/viewer/outcomes/moved",
  movedInspect: "app/viewer/outcomes/moved/inspect",
  removed: "app/viewer/outcomes/removed",
  removedInspect: "app/viewer/outcomes/removed/inspect",
  removedLong: "app/viewer/outcomes/removed/long",
  removedLoading: "app/viewer/outcomes/removed/loading",
  removedUnavailable: "app/viewer/outcomes/removed/unavailable",
  removedNoView: "app/viewer/outcomes/removed/no-view",
  removedInspectLoading: "app/viewer/outcomes/removed/inspect-loading",
  removedInspectUnavailable: "app/viewer/outcomes/removed/inspect-unavailable",
  removedDocument: "app/viewer/outcomes/removed-document",
  removedDocumentLong: "app/viewer/outcomes/removed-document/long",
  removedDocumentLoading: "app/viewer/outcomes/removed-document/loading",
  removedDocumentUnavailable:
    "app/viewer/outcomes/removed-document/unavailable",
  removedDocumentLightOnly: "app/viewer/outcomes/removed-document/light-only",
  removedDocumentInspectLoading:
    "app/viewer/outcomes/removed-document/inspect-loading",
  removedDocumentInspectUnavailable:
    "app/viewer/outcomes/removed-document/inspect-unavailable",
  removedVariant: "app/viewer/outcomes/removed-variant",
  removedVariantInspect: "app/viewer/outcomes/removed-variant/inspect",
  removedVariantInspectLoading:
    "app/viewer/outcomes/removed-variant/inspect-loading",
  removedVariantInspectUnavailable:
    "app/viewer/outcomes/removed-variant/inspect-unavailable",
} as const;

export type OutcomeDestination =
  (typeof OUTCOME_PAGES)[keyof typeof OUTCOME_PAGES];
