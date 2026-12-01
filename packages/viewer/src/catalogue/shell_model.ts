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
  EntryDetailV5,
  RemovedEntry,
} from "@mokly/model";

import { detailKey } from "./detail_fences.js";
import type {
  DetailField,
  ShellCatalogueDetails,
  ShellCatalogueReadModel,
  ShellCatalogueRoutedEntry,
  ShellCatalogueView,
  VisualProps,
} from "./scoped_types.js";

const OMITTED = { status: "omitted" } as const;
type HeldDetail = EntryDetailV5 | undefined;

const projectScreen = memoizeProjection(
  projectVisual<CatalogueScreen>,
  sameDetail,
);
const projectComponent = memoizeProjection(
  projectVisual<CatalogueComponent>,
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
  (record: RemovedEntry, entry: ShellCatalogueRoutedEntry) => ({
    ...record,
    entry,
  }),
);

/** Held details by `detailKey`. Each one already passed its fence. */
export type HeldDetails = ReadonlyMap<string, EntryDetailV5>;

/** Each field of a detail has an omitted state until it arrives. */
export function shellCatalogueModel(
  index: CatalogueReadModel,
  details: HeldDetails,
): ShellCatalogueReadModel {
  const current = (path: string) => details.get(detailKey({ path }));
  return {
    ...index,
    details,
    screens: index.screens.map((screen) =>
      projectScreen(screen, current(screen.path)),
    ),
    components: index.components.map((component) =>
      projectComponent(
        component,
        current(component.path),
        component.variantOf === undefined
          ? undefined
          : current(component.variantOf),
      ),
    ),
    pages: index.pages.map((page) => projectPage(page, current(page.path))),
    documents: index.documents.map((document) =>
      projectDocument(document, current(document.path)),
    ),
    useCases: index.useCases.map((useCase) =>
      projectUseCase(useCase, current(useCase.path)),
    ),
    removedEntries: index.removedEntries.map((record) => {
      const detail =
        record.snapshotId === undefined
          ? undefined
          : details.get(
              detailKey({
                path: record.entry.path,
                snapshotId: record.snapshotId,
              }),
            );
      return projectRemoved(record, projectEntry(record.entry, detail));
    }),
  };
}

function projectEntry(
  entry: CatalogueRecord,
  detail: HeldDetail,
): ShellCatalogueRoutedEntry {
  switch (entry.kind) {
    case "screen":
      return projectScreen(entry, detail);
    case "component":
      return projectComponent(entry, detail);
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
  entry: CatalogueRecord,
  detail: HeldDetail,
): ShellCatalogueDetails {
  return { ...entry.details, ...field(detail?.details) };
}

function propsFrom(
  detail: HeldDetail,
  owner: HeldDetail,
): DetailField<VisualProps> {
  const props = detail?.props;
  const { propSchema, controls, controlOrder } = owner ?? {};
  return props && propSchema && controls && controlOrder
    ? field({ props, propSchema, controls, controlOrder })
    : OMITTED;
}

function projectVisual<T extends CatalogueScreen | CatalogueComponent>(
  entry: T,
  detail: HeldDetail,
  schemaOwner = detail,
): Omit<T, "views" | "details"> & {
  details: ShellCatalogueDetails;
  props: DetailField<VisualProps>;
  views: ShellCatalogueView[];
} {
  return {
    ...entry,
    details: displayDetails(entry, detail),
    props: propsFrom(detail, schemaOwner),
    views: entry.views.map((view) => projectView(view, detail?.views)),
  };
}

function projectView(
  view: CatalogueView,
  views: EntryDetailV5["views"] | undefined,
): ShellCatalogueView {
  // A null view list must throw so that the catalogue boundary shows retry.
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
  };
}

/** Reuse a projection while its index record and detail inputs stay held. */
function memoizeProjection<T extends object, D, R>(
  project: (record: T, detail: D, schemaOwner?: EntryDetailV5) => R,
  same: (left: D, right: D) => boolean = Object.is,
): (record: T, detail: D, schemaOwner?: EntryDetailV5) => R {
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
