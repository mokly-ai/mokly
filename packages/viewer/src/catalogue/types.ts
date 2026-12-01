/** Public index, entry detail, deployment file, and live descriptor shapes. */

import type {
  CatalogueComponent,
  CatalogueScreen,
  RemovedPreview,
} from "@mokly/model";

export type {
  CatalogueChanges,
  CatalogueComponent,
  CatalogueDetails,
  CatalogueDocument,
  CatalogueIdentity,
  CatalogueNode,
  CataloguePage,
  CatalogueReadModel,
  CatalogueRecord,
  CatalogueScreen,
  CatalogueUsage,
  CatalogueUseCase,
  CatalogueView,
  ChangeKind,
  ChangesStatus,
  ComparisonSelection,
  DetailEntry,
  DetailFileEntry,
  DetailFileUsage,
  DetailFileView,
  DetailFileWorkspace,
  DetailMetadata,
  DetailRecords,
  DetailView,
  DeploymentFileV1,
  DocumentKey,
  EntryDetail,
  EntryDetailV5,
  EntryKind,
  EvidenceOwner,
  FamilyDetailFile,
  HistoricalDetailFile,
  InputChange,
  LiveDescriptorV3,
  LiveGeneration,
  RelatedComponent,
  RemovedEntry,
  RenderCapability,
  ResourceEvidence,
  ReviewEntryAddress,
  ReviewState,
  RuleEvidence,
  RuleStatus,
  UsageRow,
  UseCaseStep,
  ViewEvidence,
  Workspace,
} from "@mokly/model";

/** An artifact-root-relative POSIX file path without a leading slash. */
export type PublicPath = string;
/** The historical preview kind a removed record advertises. */
export type RemovedEntryPreview = RemovedPreview;
/** A component entry that varies its parent's props. */
export type CatalogueComponentVariant = CatalogueComponent & {
  variantOf: string;
};
/** The identity and display metadata every current or removed entry carries. */
export type CatalogueEntry = Pick<
  CatalogueScreen,
  | "path"
  | "detailId"
  | "previousPath"
  | "title"
  | "tags"
  | "details"
  | "changes"
>;
