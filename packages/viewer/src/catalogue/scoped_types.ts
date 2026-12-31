/** The shell's catalogue index joined with held entry details. */

import type {
  CatalogueComponent,
  CatalogueDetails,
  CatalogueDocument,
  CataloguePage,
  CatalogueReadModel,
  CatalogueScreen,
  CatalogueUsage,
  CatalogueUseCase,
  CatalogueView,
  DetailMetadata,
  DetailView,
  DocumentKey,
  EntryDetail,
  RemovedCatalogueComponent,
  RemovedCatalogueScreen,
  RemovedEntry,
  ReviewState,
  True,
  ViewEvidence,
} from "@mokly/model";

import type { HeldDetails } from "./held_details.js";

/** A field that waits for its detail. */
export type DetailField<T> =
  | { readonly status: "omitted" }
  | { readonly status: "ready"; readonly value: T };

/** Display metadata from the detail beside the index's source path. */
export type ShellCatalogueDetails = CatalogueDetails &
  DetailField<DetailMetadata>;

/** The saved values and control schema for one visual entry. */
export type VisualProps = Required<
  Pick<EntryDetail, "props" | "propSchema" | "controls" | "controlOrder">
>;

/** Detail usage, or `omitted` while the shell holds no detail for the entry. */
export type ShellCatalogueUsage =
  CatalogueUsage | { readonly status: "omitted" };

/** One index view with the usage, review state, and evidence its entry's detail carries. */
export interface ShellCatalogueView
  extends CatalogueView, Pick<DetailView, "live"> {
  documentKey: DetailField<string>;
  usage: ShellCatalogueUsage;
  state?: ReviewState;
  ignoredIds?: readonly string[];
  resourceEvidence?: ViewEvidence;
  sameDocument?: True;
}

interface VisualDetail {
  details: ShellCatalogueDetails;
  props: DetailField<VisualProps>;
  views: readonly ShellCatalogueView[];
}

export type VisualRecord =
  | CatalogueScreen
  | CatalogueComponent
  | RemovedCatalogueScreen
  | RemovedCatalogueComponent;

export type ShellVisualEntry<Entry extends VisualRecord> =
  Entry extends VisualRecord
    ? Omit<Entry, "details" | "views"> & VisualDetail
    : never;

/** A current or historical screen whose views carry detail usage. */
export type ShellCatalogueScreen = ShellVisualEntry<
  CatalogueScreen | RemovedCatalogueScreen
>;

/** A current or historical component whose views carry detail usage. */
export type ShellCatalogueComponent = ShellVisualEntry<
  CatalogueComponent | RemovedCatalogueComponent
>;

/** A component variant whose views carry detail usage. */
export type ShellCatalogueVariant = ShellCatalogueComponent & {
  variantOf: string;
};

/** A page with the resource evidence its detail carries. */
export interface ShellCataloguePage extends CataloguePage {
  details: ShellCatalogueDetails;
  documentKey: DetailField<string>;
  resourceEvidence?: ViewEvidence;
}

/** A Markdown document with the input hash of each viewable color scheme. */
export interface ShellCatalogueDocument extends CatalogueDocument {
  details: ShellCatalogueDetails;
  documentKeys: DetailField<readonly DocumentKey[]>;
}

/** An ordered use case with its display text. */
export interface ShellCatalogueUseCase extends CatalogueUseCase {
  details: ShellCatalogueDetails;
}

type ShellCatalogueNonVisual =
  ShellCataloguePage | ShellCatalogueDocument | ShellCatalogueUseCase;

/** Any current or historical entry of the working catalogue. */
export type ShellCatalogueRoutedEntry =
  ShellCatalogueScreen | ShellCatalogueNonVisual | ShellCatalogueComponent;

/** One removed record of the working catalogue. */
export interface ShellRemovedEntry extends Omit<RemovedEntry, "entry"> {
  entry:
    | ShellVisualEntry<RemovedCatalogueScreen | RemovedCatalogueComponent>
    | ShellCatalogueNonVisual;
}

/** The complete index with the usage and evidence of every held detail. */
export interface ShellCatalogueReadModel extends Omit<
  CatalogueReadModel,
  | "screens"
  | "pages"
  | "documents"
  | "useCases"
  | "components"
  | "removedEntries"
> {
  screens: readonly ShellVisualEntry<CatalogueScreen>[];
  pages: readonly ShellCataloguePage[];
  documents: readonly ShellCatalogueDocument[];
  useCases: readonly ShellCatalogueUseCase[];
  components: readonly ShellVisualEntry<CatalogueComponent>[];
  removedEntries: readonly ShellRemovedEntry[];
  /** The accepted files by `detailKey`, each fenced against this index. */
  details: HeldDetails;
}
