//! The PostCSS processor of one stylesheet root, over the context that all roots share.

use std::collections::BTreeSet;
use std::sync::Arc;

use mokly_css::delivery_record::DeliveryRecord;
use mokly_css::dependencies::DirectoryDependency;
use mokly_css::resolver::ImportResolver;
use mokly_css::types::{CssProcessor, ProcessedCss};
use mokly_sidecar::failed_lookups::FailedLookups;
use mokly_sidecar::results::Dependency;
use mokly_source_interface::read_states::ReadStates;
use mokly_source_interface::tree::SourceTree;

use crate::postcss::PostCss;
use crate::postcss_folders::Report;
use crate::postcss_lookups::RootLookups;

/// The PostCSS processor of one stylesheet root.
pub(crate) struct RootPostCss {
    shared: Arc<PostCss>,
    /// The PostCSS module of the owner part of the root.
    pub(crate) module: String,
    pub(crate) tree: Arc<dyn SourceTree>,
    pub(crate) resolver: Arc<dyn ImportResolver>,
    pub(crate) lookups: RootLookups,
}

impl RootPostCss {
    /// The files that the plugins read or looked for: those of the good results, and those of
    /// the failed requests with their states.
    pub(crate) fn lookups(&self) -> (BTreeSet<String>, FailedLookups) {
        let good = self.lookups.files(&self.shared.side.source_root);
        (good, self.lookups.failures())
    }

    /// The files that changed after the plugins of a good result read them.
    pub(crate) fn replaced(
        &self,
        sources: &dyn SourceTree,
        states: &ReadStates,
    ) -> BTreeSet<String> {
        let root = &self.shared.side.source_root;
        self.lookups.reads(root).replaced(root, sources, states)
    }

    /// The folders that the plugins reported, in a good result or before a failure.
    pub(crate) fn folders(&self) -> BTreeSet<DirectoryDependency> {
        let mut folders = self.lookups.folders();
        for (path, folder) in self.lookups.reports(&self.shared.side.source_root) {
            folders.extend(self.shared.folders(&path, &[folder]));
        }
        folders
    }
}

impl CssProcessor for RootPostCss {
    fn process(
        &self,
        path: &str,
        source: &str,
        excluded: &DeliveryRecord,
    ) -> mokly_css::error::Result<ProcessedCss> {
        self.shared.process_with(self, path, source, excluded)
    }
}

impl PostCss {
    /// The watches of the folders among `dependencies` that a transform of `stylesheet` reported.
    pub(crate) fn folders(
        &self,
        stylesheet: &str,
        dependencies: &[Dependency],
    ) -> Vec<DirectoryDependency> {
        let report = Report {
            root: &self.root,
            physical_root: &self.side.source_root,
            stylesheet,
        };
        report.folders(self.inventory_tree.as_ref(), dependencies)
    }

    /// Root-local validation shares the attempt's context, turns, failures, and module memo.
    /// `module` is the PostCSS module of the owner part of the root.
    pub(crate) fn for_root(
        self: &Arc<Self>,
        module: &str,
        tree: Arc<dyn SourceTree>,
        resolver: Arc<dyn ImportResolver>,
    ) -> Arc<RootPostCss> {
        let limit = {
            let cache = self.cache.lock().unwrap_or_else(|error| error.into_inner());
            cache.limit
        };
        Arc::new(RootPostCss {
            shared: self.clone(),
            module: module.into(),
            tree,
            resolver,
            lookups: RootLookups::new(limit),
        })
    }
}
