/**
 * The Change outcomes artboards that this family adds beside the added entry:
 * the moved outcome, and a removed entry's previous version. The removed
 * screen keeps its states as saved variants: a long screen, the previous
 * version loading and unavailable, and a viewport without a previous view.
 * The removed document keeps a long page, the loading and unavailable states,
 * a light-only document, and that document while its detail loads and after
 * its load failed. The removed screen variant keeps the loading and
 * unavailable states.
 * `../../parts/destinations.ts` spreads them into `CANVAS_PAGES`, so Canvas
 * links reach them.
 */
export const OUTCOME_PAGES = {
  moved: "app/viewer/outcomes/moved",
  movedCurrent: "app/viewer/outcomes/moved/current",
  removed: "app/viewer/outcomes/removed",
  removedLong: "app/viewer/outcomes/removed/long",
  removedLoading: "app/viewer/outcomes/removed/loading",
  removedUnavailable: "app/viewer/outcomes/removed/unavailable",
  removedNoView: "app/viewer/outcomes/removed/no-view",
  removedDocument: "app/viewer/outcomes/removed-document",
  removedDocumentLong: "app/viewer/outcomes/removed-document/long",
  removedDocumentLoading: "app/viewer/outcomes/removed-document/loading",
  removedDocumentUnavailable:
    "app/viewer/outcomes/removed-document/unavailable",
  removedDocumentLightOnly: "app/viewer/outcomes/removed-document/light-only",
  removedDocumentDetailLoading:
    "app/viewer/outcomes/removed-document/detail-loading",
  removedDocumentDetailUnavailable:
    "app/viewer/outcomes/removed-document/detail-unavailable",
  removedVariant: "app/viewer/outcomes/removed-variant",
  removedVariantLoading: "app/viewer/outcomes/removed-variant/loading",
  removedVariantUnavailable: "app/viewer/outcomes/removed-variant/unavailable",
} as const;

export type OutcomeDestination =
  (typeof OUTCOME_PAGES)[keyof typeof OUTCOME_PAGES];
