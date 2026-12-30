//! Shared workspace projection for static output and Serve.

use std::collections::BTreeMap;

use mokly_model::axes::EntryKind;
use mokly_model::public_detail::{EntryDetail, VisualKind, Workspace};
use mokly_model::usage::CatalogueUsage;

use crate::comparison_types::ComparisonResult;
use crate::error::Result;
use crate::projection_affected::Affected;
use crate::projection_changes::{Changes, EntryKey};
use crate::projection_context::Context;
use crate::{projection_affected, projection_inputs};

/// Base usage retained by a caller that already validated the views it read.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = BeforeUsageMock))]
pub trait BeforeUsage: Sync {
    /// Read at most one view's usage for projection.
    fn usage(&self, route: &str) -> Result<Option<CatalogueUsage>>;
}

/// Join current usage with retained comparison evidence without changing document bytes.
/// The caller supplies settled view usage and current Used by lists.
/// This updates comparison-owned fields and retains those Used by rows.
/// An absent workspace stays absent. An absent list stays absent until the
/// caller proves its usage inputs.
/// Metadata, counterparts, removals, and affected rows are indexed once for the batch.
pub fn apply(details: &mut BTreeMap<String, EntryDetail>, result: &ComparisonResult) -> Result<()> {
    WorkspaceProjection::new(result).apply(details)
}

/// Metadata, counterparts, removals, and affected rows of one result, indexed once so
/// that each detail's workspace can be projected on its own.
pub struct WorkspaceProjection<'a> {
    context: Context<'a>,
    affected: Affected<'a>,
    result: &'a ComparisonResult,
    before_usage: Option<&'a dyn BeforeUsage>,
}

impl<'a> WorkspaceProjection<'a> {
    /// Index the shared facts of `result`.
    pub fn new(result: &'a ComparisonResult) -> Self {
        let context = Context::new(result);
        let affected = projection_affected::index(result, &context);
        Self {
            context,
            affected,
            result,
            before_usage: None,
        }
    }

    /// Project from the base usage retained by the static view pass.
    pub fn with_before_usage(
        result: &'a ComparisonResult,
        before_usage: &'a dyn BeforeUsage,
    ) -> Self {
        Self {
            before_usage: Some(before_usage),
            ..Self::new(result)
        }
    }

    /// Update the workspaces of a batch of details in path order.
    pub fn apply(&self, details: &mut BTreeMap<String, EntryDetail>) -> Result<()> {
        for (path, detail) in details {
            let workspace = detail.workspace.take();
            detail.workspace = self.workspace(path, detail, workspace)?;
        }
        Ok(())
    }

    /// Project the settled `workspace` of the detail at `path`, as `apply` does.
    /// The detail supplies only its kind and its view usage, not its own workspace.
    /// A screen or component gets no workspace when a view of the comparison had no ready
    /// usage. Otherwise other kinds, unclassified entries, and an absent workspace keep
    /// `workspace`.
    pub fn workspace(
        &self,
        path: &str,
        detail: &EntryDetail,
        workspace: Option<Workspace>,
    ) -> Result<Option<Workspace>> {
        let context = &self.context;
        let affected = &self.affected;
        if !matches!(detail.entry.kind, EntryKind::Screen | EntryKind::Component) {
            return Ok(workspace);
        }
        if !self.result.affected_complete {
            return Ok(None);
        }
        let key = EntryKey::of(path, detail);
        let Some(classification) = context.changes.get(key, detail.entry.kind) else {
            return Ok(workspace);
        };
        let Some(mut workspace) = workspace else {
            return Ok(None);
        };
        workspace.comparison_eligible = Changes::can_compare(key.side, detail.entry.kind)
            && (context.changes.eligible(key.side, classification)
                || affected.consumers.contains(&key));
        if let Some(used_by) = workspace.used_by.as_mut() {
            for usage in used_by {
                let key = EntryKey::new(usage.removed, &usage.entry_path);
                let kind = match usage.entry_kind {
                    VisualKind::Screen => EntryKind::Screen,
                    VisualKind::Component => EntryKind::Component,
                };
                usage.comparison_eligible = Changes::can_compare(key.side, kind)
                    && context.changes.get(key, kind).is_some_and(|entry| {
                        context.changes.eligible(key.side, entry)
                            || affected.consumers.contains(&key)
                    });
            }
        }
        workspace.related_components = affected.related.get(&key).cloned().unwrap_or_default();
        if workspace.affected.is_some() {
            workspace.affected = Some(
                context
                    .rows_path(key, detail.entry.kind)
                    .and_then(|path| affected.rows.get(path))
                    .cloned()
                    .unwrap_or_default(),
            );
        }
        workspace.input_changes.clear();
        projection_inputs::append(
            key,
            detail,
            &mut workspace,
            classification,
            context,
            self.result,
            self.before_usage,
        )?;
        Ok(Some(workspace))
    }
}
