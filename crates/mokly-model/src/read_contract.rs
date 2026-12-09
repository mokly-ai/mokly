//! Typed public payload contract failures.

use thiserror::Error;

/// A specific rule violated by a public payload.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Error)]
pub enum ContractViolation {
    /// Invalid catalogue or deployment identity.
    #[error("invalid catalogue or deployment identity")]
    Identity,
    /// Invalid live generation.
    #[error("invalid live generation")]
    LiveGeneration,
    /// Duplicate or case-colliding current entry path.
    #[error("duplicate or case-colliding current entry path")]
    DuplicateCurrentPath,
    /// Invalid screen variant relationship.
    #[error("invalid screen variant relationship")]
    ScreenVariant,
    /// Nonreciprocal use-case membership.
    #[error("nonreciprocal use-case membership")]
    FlowMembership,
    /// Invalid component variant relationship.
    #[error("invalid component variant relationship")]
    ComponentVariant,
    /// Component parent supplies variant slots.
    #[error("component parent supplies variant slots")]
    ParentSlots,
    /// Invalid or nonreciprocal use-case step.
    #[error("invalid or nonreciprocal use-case step")]
    FlowStep,
    /// Invalid page document key.
    #[error("invalid page document key")]
    PageDocumentKey,
    /// Invalid document scheme keys.
    #[error("invalid document scheme keys")]
    DocumentKeys,
    /// Invalid entry path or title.
    #[error("invalid entry path or title")]
    EntryMetadata,
    /// Invalid source metadata path.
    #[error("invalid source metadata path")]
    SourcePath,
    /// Invalid or duplicate tag.
    #[error("invalid or duplicate tag")]
    Tags,
    /// Invalid view order or document key.
    #[error("invalid view order or document key")]
    Views,
    /// A ready component flag disagrees with its views or allows an ineligible kind.
    #[error("invalid component comparison eligibility")]
    ComponentComparisonEligibility,
    /// A ready view flag disagrees with its kind, entry type, or viewport.
    #[error("invalid comparison eligibility")]
    ComparisonEligibility,
    /// Invalid public prop schema.
    #[error("invalid public prop schema")]
    Schema,
    /// Invalid tagged props.
    #[error("invalid tagged props")]
    WireProps,
    /// Recorded props fail the schema.
    #[error("recorded props fail the schema")]
    PropsSchema,
    /// Invalid color scheme order.
    #[error("invalid color scheme order")]
    ColorSchemes,
    /// Tree must contain each current entry exactly once.
    #[error("tree must contain each current entry exactly once")]
    TreeEntries,
    /// Invalid folder node.
    #[error("invalid folder node")]
    TreeFolder,
    /// Folder index must be its first entry child.
    #[error("folder index must be its first entry child")]
    TreeIndex,
    /// Invalid or duplicate entry tree node.
    #[error("invalid or duplicate entry tree node")]
    TreeEntry,
    /// Variant is outside its parent or has children.
    #[error("variant is outside its parent or has children")]
    TreeVariant,
    /// Empty entry children.
    #[error("empty entry children")]
    EmptyChildren,
    /// Invalid tree order.
    #[error("invalid tree order")]
    TreeOrder,
    /// Current and removed fences are exclusive.
    #[error("current and removed fences are exclusive")]
    DetailFence,
    /// Invalid render capability.
    #[error("invalid render capability")]
    RenderCapability,
    /// Unknown or misplaced payload field.
    #[error("unknown or misplaced payload field")]
    UnknownField,
    /// Private evidence is present outside authored data.
    #[error("private payload field")]
    PrivateField,
    /// A public path escapes the repository-relative path grammar.
    #[error("invalid public repository-relative path")]
    PublicPath,
    /// Public JSON exceeds the privacy walk's depth or visit budget.
    #[error("public data limit exceeded")]
    PublicDataLimit,
    /// Current entry cannot have removed aggregate changes.
    #[error("current entry cannot have removed aggregate changes")]
    CurrentRemoved,
    /// Invalid comparison generation URL.
    #[error("invalid comparison generation URL")]
    ComparisonUrl,
    /// The base commit is a full commit id present exactly while Changes is ready.
    #[error("baseCommit must be a full commit id exactly while Changes is ready")]
    BaseCommit,
    /// Removed entry must have removed changes.
    #[error("removed entry must have removed changes")]
    RemovedChanges,
    /// Removed entry cannot carry previousPath.
    #[error("removed entry cannot carry previousPath")]
    RemovedPreviousPath,
    /// Duplicate or case-colliding removed entry path.
    #[error("duplicate or case-colliding removed entry path")]
    DuplicateRemovedPath,
    /// ParentTitle is required exactly on removed variants.
    #[error("parentTitle is required exactly on removed variants")]
    RemovedParentTitle,
    /// Invalid historical variant path.
    #[error("invalid historical variant path")]
    RemovedVariant,
    /// Invalid or duplicate snapshot identity.
    #[error("invalid or duplicate snapshot identity")]
    Snapshot,
    /// Snapshot identity is required with comparisonUrl.
    #[error("snapshot identity is required with comparisonUrl")]
    MissingSnapshot,
    /// Invalid detail identity or fence value.
    #[error("invalid detail identity or fence value")]
    DetailIdentity,
    /// Invalid detail entry path.
    #[error("invalid detail entry path")]
    DetailPath,
    /// Views and workspace belong only to visual entries.
    #[error("views and workspace belong only to visual entries")]
    DetailKind,
    /// Workspace lists must be present only on their detail owner.
    #[error("workspace lists are misplaced or incomplete")]
    Workspace,
    /// A usage row has an invalid instance key or a zero count.
    #[error("invalid usage row")]
    UsageRow,
    /// Detail control order must list every editable property exactly once.
    #[error("detail control order must list every editable property exactly once")]
    ControlOrder,
    /// Root resource evidence belongs only to pages.
    #[error("root resource evidence belongs only to pages")]
    DetailEvidence,
    /// View state and ignore ids travel with view evidence; `before` only on current visual entries.
    #[error(
        "view state and ignore ids travel with view evidence; before only on current visual entries"
    )]
    DetailComparison,
    /// Detail review reasons must use the review's sorted unique order.
    #[error("detail review reasons must use the review's sorted unique order")]
    DetailReasons,
    /// Detail reasons are present exactly for ready included index records.
    #[error("detail reasons must match ready included Changes membership")]
    DetailReasonsPresence,
    /// Instance or slot key does not match its material preimage.
    #[error("invalid usage digest or local id")]
    UsageKey,
    /// Usage arrays or input-scope encounter order are invalid.
    #[error("invalid usage order or duplicate record")]
    UsageOrder,
    /// A usage record names an absent or incompatible record.
    #[error("invalid usage reference")]
    UsageReference,
    /// A usage input graph contains a cycle.
    #[error("usage ownership or slot graph contains a cycle")]
    UsageCycle,
    /// A source location is unsafe or has invalid coordinates.
    #[error("invalid usage source location")]
    UsageSource,
    /// Physical region order, parent, root, or coverage is invalid.
    #[error("invalid usage range")]
    UsageRange,
    /// Invalid recorded usage props.
    #[error("invalid recorded usage props")]
    UsageProps,
    /// Element map exceeds the regular-file byte limit.
    #[error("file size limit exceeded")]
    ElementMapSize,
    /// Element map has a value outside its format's shape.
    #[error("invalid map shape")]
    ElementShape,
    /// Element map exceeds the row limit.
    #[error("row limit exceeded")]
    ElementRows,
    /// Element map count differs from the number of rows.
    #[error("count does not match rows")]
    ElementCount,
    /// Element map tag checksum differs from the checksum of its rows.
    #[error("tag checksum does not match rows")]
    ElementChecksum,
    /// An element row refers to an absent string or region.
    #[error("row references an absent string or region")]
    ElementReference,
    /// An element row names a parent outside its open ancestors.
    #[error("parent must be an open ancestor in element order")]
    ElementParent,
    /// A region has an invalid key or a root is outside index zero.
    #[error("invalid element region key or root position")]
    ElementRegion,
    /// A row's owner is absent or comes before its parent's owner region.
    #[error("owner region must be at or after the parent's owner region")]
    ElementOwner,
    /// A region has an invalid place or names a place while it owns an element.
    #[error("invalid place for an element region")]
    ElementPlace,
    /// An element source path violates the repository-relative path grammar.
    #[error("invalid element source path")]
    ElementSourcePath,
}
