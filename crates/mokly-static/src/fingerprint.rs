//! Selected source digests and root membership protect one static generation.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_graph::source_snapshot::SourceSnapshot;
use mokly_source_interface::error;
use mokly_source_interface::tree::{Node, SourceTree};

use crate::error::{Error, InternalError, Result};
use crate::fingerprint_evidence::Evidence;
use crate::fingerprint_observation::Observation;
use crate::fingerprint_walk::{self, Membership};
use crate::input_selection::Selection;

mod source_reads;

/// Captured source reads. Rechecks include inputs beneath normally excluded directories.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = InputTreeMock))]
pub trait InputTree: SourceTree {
    /// Select configured root members and authored configuration inputs before callbacks.
    fn begin(&self, config: &ResolvedConfig, excluded: &[PathBuf]) -> Result<()>;
    /// Capture inventoried sources and require the sidecar's consumed module digests.
    ///
    /// Stylesheet bytes belong to stylesheet processing, so a reused bundle can
    /// hold an older stylesheet digest. A stylesheet keeps the digest of the
    /// build's own read instead.
    ///
    /// `dependency_files` gives the repository paths of each source that `paths`
    /// lists by its logical name in a dependency root.
    fn capture(
        &self,
        root: &Path,
        paths: &[String],
        dependency_files: &BTreeMap<String, BTreeSet<String>>,
        module_digests: &BTreeMap<String, Option<String>>,
    ) -> Result<()>;
    /// Return the first recorded content digest without reading the source again.
    fn captured_digest(&self, path: &Path) -> Result<String>;
    /// Verify every explicitly read source of the head and its resolved identity.
    ///
    /// The final recheck compares root membership, unreadable markers,
    /// resolved identities, and live streaming digests with the captured
    /// values. It reads no file body for parsing or delivery.
    fn verify(&self) -> Result<()>;
    /// Verify every read of the base copy. Only Changes depend on them.
    fn verify_base(&self) -> Result<()>;
}

/// Generation source wrapper with immutable reads and a final live recheck.
pub struct CapturedTree {
    evidence: Evidence,
    snapshot: SourceSnapshot,
    live: Arc<dyn SourceTree>,
    reads: Mutex<BTreeMap<PathBuf, Observation<String>>>,
    nodes: Mutex<BTreeMap<PathBuf, Observation<Option<Node>>>>,
    roots: Mutex<Option<RootCapture>>,
}

struct RootCapture {
    selection: Selection,
    members: Membership,
    absent_storybook: BTreeSet<PathBuf>,
}
impl CapturedTree {
    /// Capture one build's inputs without retaining a second copy of their bytes.
    pub fn new(tree: Arc<dyn SourceTree>) -> Self {
        Self {
            evidence: Evidence::default(),
            snapshot: SourceSnapshot::new(tree.clone()),
            live: tree,
            reads: Mutex::new(BTreeMap::new()),
            nodes: Mutex::new(BTreeMap::new()),
            roots: Mutex::new(None),
        }
    }
}
impl InputTree for CapturedTree {
    #[tracing::instrument(name = "output.fingerprint", skip_all, err, fields(input_paths = tracing::field::Empty, retained_bytes = tracing::field::Empty))]
    fn begin(&self, config: &ResolvedConfig, excluded: &[PathBuf]) -> Result<()> {
        let selection = Selection::new(config, excluded)?;
        let absent_storybook = self.evidence.storybook(config, self, self.live.as_ref())?;
        for root in &config.roots {
            let _ = self.project(&root.directory);
        }
        let members = fingerprint_walk::capture(self, &selection);
        for path in members
            .files
            .iter()
            .chain(&config.authored_inputs)
            .chain([&config.file])
        {
            if let Ok(Some(node)) = self.project(path)
                && node.identity.starts_with(&config.repo_root)
            {
                let _ = self.digest(&node.identity);
            }
        }
        tracing::Span::current().record(
            "input_paths",
            self.reads
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .len() as u64,
        );
        tracing::Span::current().record("retained_bytes", self.snapshot.retained_bytes() as u64);
        *self.roots.lock().unwrap_or_else(|error| error.into_inner()) = Some(RootCapture {
            selection,
            members,
            absent_storybook,
        });
        Ok(())
    }

    #[tracing::instrument(name = "output.input-digests", skip_all, err, fields(input_paths = tracing::field::Empty, retained_bytes = tracing::field::Empty))]
    fn capture(
        &self,
        root: &Path,
        paths: &[String],
        dependency_files: &BTreeMap<String, BTreeSet<String>>,
        module_digests: &BTreeMap<String, Option<String>>,
    ) -> Result<()> {
        self.evidence.verify(self, self.live.as_ref())?;
        let files = paths.iter().flat_map(|path| {
            let files = dependency_files.get(path);
            let listed = files.is_none().then_some(path);
            let files = files.into_iter().flatten().chain(listed);
            files.map(move |file| (path, file))
        });
        for (path, file) in files {
            let absolute = root.join(file);
            if let Some(None) = module_digests.get(path) {
                return Err(InternalError::MissingModuleDigest { path: absolute }.into());
            }
            let node = source(self.project(&absolute))?.ok_or_else(|| Error::InputsChanged {
                path: absolute.clone(),
            })?;
            if !node.identity.starts_with(root) {
                return Err(Error::InputsChanged { path: absolute });
            }
            let captured = Observation::from(&self.digest(&node.identity));
            if let Some(Some(expected)) = module_digests.get(path)
                && !path.ends_with(".css")
            {
                let baseline = Observation::Value(expected.clone());
                let previous = self
                    .reads
                    .lock()
                    .unwrap_or_else(|error| error.into_inner())
                    .insert(node.identity, baseline.clone());
                if captured != baseline || previous.as_ref().is_some_and(|hash| *hash != baseline) {
                    return Err(Error::InputsChanged { path: absolute });
                }
            }
        }
        tracing::Span::current().record(
            "input_paths",
            self.reads
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .len() as u64,
        );
        tracing::Span::current().record("retained_bytes", self.snapshot.retained_bytes() as u64);
        Ok(())
    }
    fn captured_digest(&self, path: &Path) -> Result<String> {
        self.reads
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .get(path)
            .and_then(Observation::value)
            .cloned()
            .ok_or_else(|| Error::InputsChanged { path: path.into() })
    }

    #[tracing::instrument(name = "output.recheck", skip_all, err, fields(input_paths = tracing::field::Empty, retained_bytes = tracing::field::Empty))]
    fn verify(&self) -> Result<()> {
        self.evidence.verify(self, self.live.as_ref())?;
        let roots = self.roots.lock().unwrap_or_else(|error| error.into_inner());
        if let Some(roots) = roots.as_ref() {
            roots.members.verify(&fingerprint_walk::capture(
                self.live.as_ref(),
                &roots.selection,
            ))?;
        }
        let reads = self.reads.lock().unwrap_or_else(|error| error.into_inner());
        tracing::Span::current().record("input_paths", reads.len() as u64);
        tracing::Span::current().record("retained_bytes", self.snapshot.retained_bytes() as u64);
        for (path, node) in self
            .nodes
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .iter()
        {
            let selected = reads.contains_key(path)
                || node
                    .value()
                    .and_then(Option::as_ref)
                    .is_some_and(|node| reads.contains_key(&node.identity))
                || roots.as_ref().is_some_and(|roots| {
                    roots.selection.root(path)
                        || roots.members.files.contains(path)
                        || roots.absent_storybook.contains(path)
                });
            if !selected {
                continue;
            }
            if Observation::from(&self.live.project(path)) != *node {
                return Err(Error::InputsChanged { path: path.clone() });
            }
        }
        for (path, hash) in reads.iter() {
            if Observation::from(&self.live.digest(path)) != *hash {
                return Err(Error::InputsChanged { path: path.clone() });
            }
        }
        Ok(())
    }

    fn verify_base(&self) -> Result<()> {
        self.evidence.verify_base(self.live.as_ref())
    }
}

/// Preserve typed source errors at the assembly boundary.
pub fn source<T>(result: error::Result<T>) -> Result<T> {
    match result {
        Ok(value) => Ok(value),
        Err(source) => Err(InternalError::Source { source }.into()),
    }
}
