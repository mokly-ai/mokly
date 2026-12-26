//! The PostCSS processor of one stylesheet root, over the context that all roots share.

use std::collections::BTreeSet;
use std::path::Path;
use std::sync::Arc;

use mokly_css::delivery_record::DeliveryRecord;
use mokly_css::resolver::ImportResolver;
use mokly_css::types::{CssProcessor, ProcessedCss};
use mokly_sidecar::failed_lookups::FailedLookups;
use mokly_source_interface::tree::SourceTree;

use crate::postcss::PostCss;
use crate::postcss_lookups::{RootLookups, names};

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
    /// the failed requests with their states. A file that is not `settled` can be an output of a
    /// plugin, so it is no repair.
    pub(crate) fn lookups(
        &self,
        settled: &dyn Fn(&Path) -> bool,
    ) -> (BTreeSet<String>, FailedLookups) {
        let shared = &self.shared;
        let root = &shared.side.source_root;
        let requests = self.lookups.stylesheets();
        let results = requests.iter().filter_map(|(key, path)| {
            let result = shared.cached(key)?.result;
            Some(names(&result, path, root, settled))
        });
        let mut failed = self.lookups.failures();
        failed.retain(|name, state| state.is_none() || settled(&root.join(name)));
        (results.flatten().collect(), failed)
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
    /// Root-local validation shares the attempt's context, turns, failures, and module memo.
    /// `module` is the PostCSS module of the owner part of the root.
    pub(crate) fn for_root(
        self: &Arc<Self>,
        module: &str,
        tree: Arc<dyn SourceTree>,
        resolver: Arc<dyn ImportResolver>,
    ) -> Arc<RootPostCss> {
        Arc::new(RootPostCss {
            shared: self.clone(),
            module: module.into(),
            tree,
            resolver,
            lookups: RootLookups::default(),
        })
    }
}
