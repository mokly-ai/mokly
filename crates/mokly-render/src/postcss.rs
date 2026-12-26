//! Consumer PostCSS runs in an explicit side-specific context, before scoping. Each
//! stylesheet root names the module of its owner part, and the modules of all parts
//! share the context.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_css::delivery_record::DeliveryRecord;
use mokly_css::error::{CssError, InternalError};
use mokly_css::resolver::ImportResolver;
use mokly_css::types::{CssProcessor, ProcessedCss};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_sidecar::error::Error;
use mokly_sidecar::methods::{Call, ProcessCss};
use mokly_sidecar::pool::SidecarPool;
use mokly_sidecar::results::{Css, DependencyKind};
use mokly_source_interface::tree::SourceTree;

use crate::dependency_usage::DependencyUsage;
use crate::error::{RenderError, Result};
use crate::leases::ContextLease;
use crate::postcss_cache::{CssCache, CssRecord, result_key};
use crate::postcss_read_inventory::ModuleDigests;
use crate::postcss_turns::Turns;
use crate::side::SideInputs;
use crate::{postcss_imports, postcss_inventory, postcss_nested, postcss_read_inventory};

pub(crate) struct PostCss {
    pub(crate) usage: Arc<dyn DependencyUsage>,
    pub(crate) lease: Arc<ContextLease>,
    pub(crate) pool: Arc<dyn SidecarPool>,
    pub(crate) tree: Arc<dyn SourceTree>,
    pub(crate) inventory_tree: Arc<dyn SourceTree>,
    pub(crate) root: PathBuf,
    pub(crate) side: SideInputs,
    /// Each PostCSS module of the parts, with the name of its `postcss` setting in messages.
    pub(crate) modules: BTreeMap<String, MessageText>,
    pub(crate) cache: Arc<Mutex<CssCache>>,
    /// One sidecar request of this context at a time, held outside the shared cache lock.
    pub(crate) turns: Turns,
    pub(crate) module_digests: ModuleDigests,
}

struct RootPostCss {
    shared: Arc<PostCss>,
    /// The PostCSS module of the owner part of the root.
    module: String,
    tree: Arc<dyn SourceTree>,
    resolver: Arc<dyn ImportResolver>,
}

impl CssProcessor for RootPostCss {
    fn process(
        &self,
        path: &str,
        source: &str,
        excluded: &DeliveryRecord,
    ) -> mokly_css::error::Result<ProcessedCss> {
        self.shared.process_with(
            &self.module,
            path,
            source,
            excluded,
            self.tree.as_ref(),
            self.resolver.as_ref(),
        )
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
    ) -> Arc<dyn CssProcessor> {
        Arc::new(RootPostCss {
            shared: self.clone(),
            module: module.into(),
            tree,
            resolver,
        })
    }

    fn process_with(
        &self,
        module: &str,
        path: &str,
        source: &str,
        excluded: &DeliveryRecord,
        tree: &dyn SourceTree,
        resolver: &dyn ImportResolver,
    ) -> mokly_css::error::Result<ProcessedCss> {
        let (given, names) = postcss_imports::select(&self.side, resolver, path, source)?;
        match self.process_input(module, path, (source, &given), excluded, tree, resolver) {
            Ok(processed) => Ok(ProcessedCss {
                text: names.restore(path, processed.text)?,
                ..processed
            }),
            Err(RenderError::Css { source }) => Err(source),
            Err(source) => match source.diagnostic() {
                Some(source) => Err(CssError::Runtime { source }),
                None => Err(CssError::Internal(InternalError::Provider {
                    source: Box::new(source),
                })),
            },
        }
    }
    /// The effective input is the whole sidecar request, so the same file under another
    /// module is a distinct input of the context. The exclusion check reads the authored
    /// text, and the plugins read the given text.
    fn process_input(
        &self,
        module: &str,
        path: &str,
        (source, given): (&str, &str),
        excluded: &DeliveryRecord,
        tree: &dyn SourceTree,
        resolver: &dyn ImportResolver,
    ) -> Result<ProcessedCss> {
        let request = self.process_request(module, path, given);
        let key = result_key(&request)?;
        let mut record = match self.cached(&key) {
            Some(record) => record,
            None => self.request(&key, request)?,
        };
        postcss_nested::validate(&postcss_nested::Input {
            tree,
            sources: self.inventory_tree.as_ref(),
            resolver,
            root: &self.root,
            side: &self.side,
            path,
            source,
            excluded,
            dependencies: &record.result.dependencies,
        })?;
        if let Some(processed) = &record.processed {
            return Ok(processed.clone());
        }
        let inventory = {
            let mut cache = self.cache.lock().unwrap_or_else(|error| error.into_inner());
            let inventory = postcss_inventory::collect(
                self.inventory_tree.as_ref(),
                cache.scans.entry(self.side.context.clone()).or_default(),
                &self.root,
                &self.side.source_root,
                path,
                record.result.dependencies.clone(),
            );
            cache.trim();
            inventory?
        };
        let read_evidence = postcss_read_inventory::collect(
            self.tree.as_ref(),
            &self.root,
            &self.side,
            &inventory,
            &record.result.read_evidence,
            &self.module_digests,
        );
        let processed = ProcessedCss {
            read_evidence,
            text: record.result.text.clone(),
            inputs: inventory.inputs,
            plugin_inputs: inventory.plugin_inputs,
            directories: inventory.directories,
        };
        record.processed = Some(processed.clone());
        self.cache
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .insert(key, record);
        Ok(processed)
    }

    fn cached(&self, key: &str) -> Option<CssRecord> {
        let mut cache = self.cache.lock().unwrap_or_else(|error| error.into_inner());
        cache.purge();
        cache.records.get(key).cloned()
    }

    /// Wait for this context's turn, then reuse a result or a failure that arrived meanwhile.
    fn request(&self, key: &str, request: ProcessCss) -> Result<CssRecord> {
        let mut turn = self.turns.take();
        if let Some(record) = self.cached(key) {
            return Ok(record);
        }
        if let Some(source) = turn.failure(key) {
            return Err(RenderError::Css {
                source: CssError::Runtime { source },
            });
        }
        let result = match self.process_css(request) {
            Ok(result) => result,
            Err(error) => {
                if let Some(diagnostic) = error.diagnostic() {
                    turn.fail(key, diagnostic, error.lost_child());
                }
                return Err(error);
            }
        };
        let record = CssRecord {
            result,
            processed: None,
        };
        let cached = record.clone();
        self.cache
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .insert(key.into(), cached);
        Ok(record)
    }

    /// The sidecar request that transforms `source` at `path` with the PostCSS module
    /// `module` in the context of this side.
    fn process_request(&self, module: &str, path: &str, source: &str) -> ProcessCss {
        ProcessCss {
            repository_roots: self
                .side
                .repository_roots
                .iter()
                .map(|root| root.to_string_lossy().into_owned())
                .collect(),
            context: self.side.context.clone(),
            source_root: self.side.source_root.to_string_lossy().into_owned(),
            module_resolution: self.side.module_resolution.clone(),
            postcss: module.into(),
            source_path: path.into(),
            text: source.into(),
        }
    }

    /// A load failure of the module names the `postcss` setting of its part.
    #[tracing::instrument(name = "css.postcss", skip_all, err)]
    fn process_css(&self, request: ProcessCss) -> Result<Css> {
        self.lease.begin_use();
        let setting = self.modules.get(&request.postcss);
        let result = match self.pool.request(Call::ProcessCss(request)) {
            Ok(result) => result.into_css(),
            Err(Error::Postcss { source }) => {
                let setting = setting
                    .cloned()
                    .unwrap_or_else(|| MessageText::from(fixed!("postcss")));
                return Err(RenderError::Css {
                    source: CssError::Runtime {
                        source: source.diagnostic_for(&setting),
                    },
                });
            }
            Err(source) => return Err(RenderError::Sidecar { source }),
        };
        for directory in result.unmapped_dependency_directories.iter().flatten() {
            self.usage.unmapped(directory);
        }
        for dependency in &result.dependencies {
            if matches!(dependency.kind, DependencyKind::File)
                && let Some(path) = self.side.logical_dependency(Path::new(&dependency.path))
            {
                self.usage.record(&self.side.dependency_aliases, &path);
            }
        }
        Ok(result)
    }
}

#[cfg(test)]
#[path = "_tests_/postcss_imports_tests.rs"]
mod postcss_imports_tests;

#[cfg(test)]
#[path = "_tests_/postcss_request_tests.rs"]
mod postcss_request_tests;

#[cfg(test)]
#[path = "_tests_/postcss_support.rs"]
mod postcss_support;

#[cfg(test)]
#[path = "_tests_/postcss_lock_tests.rs"]
mod postcss_lock_tests;

#[cfg(test)]
#[path = "_tests_/postcss_failure_tests.rs"]
mod postcss_failure_tests;

#[cfg(test)]
#[path = "_tests_/postcss_key_tests.rs"]
mod postcss_key_tests;
