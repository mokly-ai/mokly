/** Public index, entry detail, deployment file, and live descriptor shapes. */

import type { CatalogueRecord, RemovedPreview } from "@mokly/model";

export type {
  CatalogueChanges,
  CatalogueComponent,
  CatalogueComponentParent,
  CatalogueComponentVariant,
  CatalogueDetails,
  CatalogueDocument,
  CatalogueIdentity,
  CatalogueNode,
  CataloguePage,
  CatalogueReadModel,
  CatalogueRecord,
  CatalogueScreen,
  CatalogueScreenParent,
  CatalogueScreenVariant,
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
  RemovedCatalogueComponent,
  RemovedCatalogueRecord,
  RemovedCatalogueScreen,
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
/** The identity and display metadata every current or removed entry carries. */
export type CatalogueEntry = Pick<
  CatalogueRecord,
  "path" | "previousPath" | "title" | "tags" | "details" | "changes"
>;
