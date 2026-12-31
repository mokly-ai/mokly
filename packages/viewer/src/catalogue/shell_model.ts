/** Combine index records with their accepted entry details. */

import type {
  CatalogueComponent,
  CatalogueDocument,
  CataloguePage,
  CatalogueReadModel,
  CatalogueRecord,
  CatalogueScreen,
  CatalogueUseCase,
  CatalogueView,
  EntryDetail,
  RemovedCatalogueComponent,
  RemovedCatalogueRecord,
  RemovedCatalogueScreen,
  RemovedEntry,
} from "@mokly/model";

import { heldEntryDetail, type HeldDetails } from "./held_details.js";
import { memberControls } from "./member_controls.js";
import type {
  DetailField,
  ShellCatalogueDetails,
  ShellCatalogueReadModel,
  ShellCatalogueView,
  ShellRemovedEntry,
  ShellVisualEntry,
  VisualProps,
  VisualRecord,
} from "./scoped_types.js";

const OMITTED = { status: "omitted" } as const;
type HeldDetail = EntryDetail | undefined;

const projectScreen = memoizeProjection(
  projectVisual<CatalogueScreen>,
  sameDetail,
);
const projectComponent = memoizeProjection(
  projectVisual<CatalogueComponent>,
  sameDetail,
);
const projectRemovedVisual = memoizeProjection(
  projectVisual<RemovedCatalogueScreen | RemovedCatalogueComponent>,
  sameDetail,
);
const projectPage = memoizeProjection(
  (entry: CataloguePage, detail: HeldDetail) => ({
    ...entry,
    details: displayDetails(entry, detail),
    documentKey: field(detail?.documentKey),
    ...(detail?.resourceEvidence
      ? { resourceEvidence: detail.resourceEvidence }
      : {}),
  }),
  sameDetail,
);
const projectDocument = memoizeProjection(
  (entry: CatalogueDocument, detail: HeldDetail) => ({
    ...entry,
    details: displayDetails(entry, detail),
    documentKeys: field(detail?.documentKeys),
  }),
  sameDetail,
);
const projectUseCase = memoizeProjection(
  (entry: CatalogueUseCase, detail: HeldDetail) => ({
    ...entry,
    details: displayDetails(entry, detail),
  }),
  sameDetail,
);
const projectRemoved = memoizeProjection(
  (record: RemovedEntry, entry: ShellRemovedEntry["entry"]) => ({
    ...record,
    entry,
  }),
);

/** Each field of a detail has an omitted state until it arrives. */
export function shellCatalogueModel(
  index: CatalogueReadModel,
  details: HeldDetails,
): ShellCatalogueReadModel {
  const current = (entry: CatalogueRecord) => heldEntryDetail(details, entry);
  return {
    ...index,
    details,
    screens: index.screens.map((screen) =>
      projectScreen(screen, current(screen)),
    ),
    components: index.components.map((component) =>
      projectComponent(
        component,
        current(component),
        "variantOf" in component
          ? heldEntryDetail(details, { path: component.variantOf })
          : undefined,
      ),
    ),
    pages: index.pages.map((page) => projectPage(page, current(page))),
    documents: index.documents.map((document) =>
      projectDocument(document, current(document)),
    ),
    useCases: index.useCases.map((useCase) =>
      projectUseCase(useCase, current(useCase)),
    ),
    removedEntries: index.removedEntries.map((record) => {
      const detail =
        record.snapshotId === undefined
          ? undefined
          : heldEntryDetail(details, record.entry, record.snapshotId);
      return projectRemoved(record, projectEntry(record.entry, detail));
    }),
  };
}

function projectEntry(
  entry: RemovedCatalogueRecord,
  detail: HeldDetail,
): ShellRemovedEntry["entry"] {
  switch (entry.kind) {
    case "screen":
    case "component":
      return projectRemovedVisual(entry, detail);
    case "page":
      return projectPage(entry, detail);
    case "document":
      return projectDocument(entry, detail);
    case "use-case":
      return projectUseCase(entry, detail);
  }
}

function field<T>(value: T | undefined): DetailField<T> {
  return value === undefined ? OMITTED : { status: "ready", value };
}

function displayDetails(
  entry: Pick<CatalogueRecord, "details">,
  detail: HeldDetail,
): ShellCatalogueDetails {
  return { ...entry.details, ...field(detail?.details) };
}

/**
 * An entry's saved props with the fields that its controls use. `owner` holds
 * the family's head: the entry itself, or a component variant's parent.
 */
function propsFrom(
  detail: HeldDetail,
  owner: HeldDetail,
): DetailField<VisualProps> {
  const props = detail?.props;
  const member = memberControls(owner, detail?.controls);
  return props && member ? field({ props, ...member }) : OMITTED;
}

function projectVisual<T extends VisualRecord>(
  entry: T,
  detail: HeldDetail,
  schemaOwner?: EntryDetail,
): ShellVisualEntry<T>;
function projectVisual(
  entry: VisualRecord,
  detail: HeldDetail,
  schemaOwner = detail,
): ShellVisualEntry<VisualRecord> {
  return {
    ...entry,
    details: displayDetails(entry, detail),
    props: propsFrom(detail, schemaOwner),
    views: entry.views.map((view) => projectView(view, detail?.views)),
  };
}

function projectView(
  view: CatalogueView,
  views: EntryDetail["views"] | undefined,
): ShellCatalogueView {
  const held =
    views === undefined
      ? undefined
      : views.find(
          (candidate) =>
            candidate.viewport === view.viewport &&
            candidate.colorScheme === view.colorScheme,
        );
  return {
    ...view,
    documentKey: field(held?.documentKey),
    usage: held?.usage ?? OMITTED,
    ...(held?.state ? { state: held.state } : {}),
    ...(held?.ignoredIds ? { ignoredIds: held.ignoredIds } : {}),
    ...(held?.resourceEvidence
      ? { resourceEvidence: held.resourceEvidence }
      : {}),
    ...(held?.sameDocument === true ? { sameDocument: held.sameDocument } : {}),
    ...(held?.live === true ? { live: held.live } : {}),
  };
}

/** Reuse a projection while its index record and detail inputs stay held. */
function memoizeProjection<T extends object, D, R>(
  project: (record: T, detail: D, schemaOwner?: EntryDetail) => R,
  same: (left: D, right: D) => boolean = Object.is,
): (record: T, detail: D, schemaOwner?: EntryDetail) => R {
  const projections = new WeakMap<
    T,
    { detail: D; schemaOwner: HeldDetail; result: R }
  >();
  return (record, detail, schemaOwner) => {
    const held = projections.get(record);
    if (
      held &&
      same(held.detail, detail) &&
      sameDetail(held.schemaOwner, schemaOwner)
    )
      return held.result;
    const result = project(record, detail, schemaOwner);
    projections.set(record, { detail, schemaOwner, result });
    return result;
  };
}

/** Serve can stamp a new revision on the same detail content. */
function sameDetail(left: HeldDetail, right: HeldDetail): boolean {
  return left?.detailId === right?.detailId;
}
