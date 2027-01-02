//! Static validation retains external read baselines through every cache and worker lifetime.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_source_interface::error::{self, SourceError};
use mokly_source_interface::identity_evidence;
use mokly_source_interface::range_evidence;
use mokly_source_interface::read_evidence::ReadBaseline;
use mokly_source_interface::tree::{FileKind, Node, SourceTree};

use crate::error::{Error, Result};

type Reads = BTreeMap<PathBuf, BTreeSet<ReadBaseline>>;

/// The reads of the base copy. A change there concerns Changes only.
#[derive(Default)]
struct Pinned {
    inputs: Reads,
    /// The repository path of each file in the base copy.
    names: BTreeMap<PathBuf, PathBuf>,
    failure: Option<PathBuf>,
}

#[derive(Default)]
pub(crate) struct Evidence {
    inputs: Mutex<Reads>,
    pinned: Mutex<Pinned>,
    /// Links to a target outside the repository. No error can name the target, so
    /// only this evidence reads it.
    outside: Mutex<BTreeSet<PathBuf>>,
}

impl Evidence {
    pub(crate) fn storybook(
        &self,
        config: &ResolvedConfig,
        captured: &dyn SourceTree,
        live: &dyn SourceTree,
    ) -> Result<BTreeSet<PathBuf>> {
        let inputs = config.storybook_evidence();
        let discovery = config.storybook_discovery_inputs();
        // A read that only gives link titles selects no source of the build, so
        // its files can resolve outside the repository.
        let accepted = |name: &str, node: &Node| {
            node.kind == FileKind::File
                && (!discovery.contains_key(name) || node.identity.starts_with(&config.repo_root))
        };
        let mut absent = BTreeSet::new();
        for name in inputs.absent {
            let path = config.repo_root.join(name);
            if !captured
                .project(&path)
                .is_ok_and(|node| node.is_none_or(|node| node.kind != FileKind::File))
            {
                return Err(Error::InputsChanged { path });
            }
            absent.insert(path);
        }
        for name in inputs.unreadable {
            let path = config.repo_root.join(&name);
            let target = match captured.project(&path) {
                Ok(Some(node)) if accepted(&name, &node) => node.identity,
                Err(_) => path.clone(),
                _ => return Err(Error::InputsChanged { path }),
            };
            if !target.starts_with(&config.repo_root) {
                self.record_outside(path);
            } else if captured.digest(&target).is_ok() {
                return Err(Error::InputsChanged { path });
            }
        }
        for (name, versions) in inputs.versions.inputs {
            let path = config.repo_root.join(&name);
            let node = captured.project(&path).ok().flatten();
            let Some(node) = node.filter(|node| accepted(&name, node)) else {
                return Err(Error::InputsChanged { path });
            };
            for version in versions {
                self.record(&path, &version);
            }
            if !node.identity.starts_with(&config.repo_root) {
                self.record_outside(path);
            }
        }
        self.verify(captured, live)?;
        Ok(absent)
    }

    pub(crate) fn record_pinned(
        &self,
        path: &Path,
        name: &Path,
        baseline: &ReadBaseline,
        digest: Option<&str>,
    ) -> error::Result<()> {
        let mut pinned = self
            .pinned
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if Some(baseline.digest()) == digest {
            if baseline.identity().is_some() {
                pinned.names.insert(path.into(), name.into());
                insert(&mut pinned.inputs, path, baseline);
            }
            return Ok(());
        }
        pinned.failure.get_or_insert_with(|| name.into());
        Err(SourceError::BaseChanged { path: name.into() })
    }
    /// A plugin can write a loaded module again, also for another stylesheet. That write does not
    /// make the output stale.
    pub(crate) fn record(&self, path: &Path, baseline: &ReadBaseline) {
        let mut inputs = self
            .inputs
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        insert(&mut inputs, path, baseline);
    }

    fn record_outside(&self, path: PathBuf) {
        self.outside
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .insert(path);
    }

    pub(crate) fn verify(&self, captured: &dyn SourceTree, live: &dyn SourceTree) -> Result<()> {
        let inputs = self
            .inputs
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let outside = self
            .outside
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        for path in outside.iter().filter(|path| !inputs.contains_key(*path)) {
            let node = captured.project(path).ok().flatten();
            let current = live.project(path).ok().flatten();
            if node != current || node.is_some_and(|node| live.digest(&node.identity).is_ok()) {
                return Err(Error::InputsChanged { path: path.clone() });
            }
        }
        for (path, versions) in inputs.iter() {
            if !unchanged(path, versions, captured, !outside.contains(path), live) {
                return Err(Error::InputsChanged { path: path.clone() });
            }
        }
        Ok(())
    }

    /// Check the reads of the base copy apart from the inputs of the head.
    pub(crate) fn verify_base(&self, live: &dyn SourceTree) -> Result<()> {
        let pinned = self
            .pinned
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let changed = pinned.failure.as_ref().or_else(|| {
            let changed = pinned
                .inputs
                .iter()
                .find(|(path, versions)| !unchanged(path, versions, live, false, live));
            changed.and_then(|(path, _)| pinned.names.get(path))
        });
        match changed {
            Some(path) => Err(Error::BaseChanged { path: path.clone() }),
            None => Ok(()),
        }
    }
}

fn insert(reads: &mut Reads, path: &Path, baseline: &ReadBaseline) {
    if !matches!(baseline, ReadBaseline::Loaded(_)) {
        reads
            .entry(path.into())
            .or_default()
            .insert(baseline.clone());
    }
}

/// Whether `live` still has each read. With `digests`, so must the bytes that `captured` kept.
fn unchanged(
    path: &Path,
    versions: &BTreeSet<ReadBaseline>,
    captured: &dyn SourceTree,
    digests: bool,
    live: &dyn SourceTree,
) -> bool {
    let node = captured.project(path).ok().flatten();
    let current = live.project(path).ok().flatten();
    let Some(node) = node.filter(|node| Some(node) == current.as_ref()) else {
        return false;
    };
    if versions
        .iter()
        .filter_map(ReadBaseline::identity)
        .any(|identity| !identity_evidence::matches(live, path, identity))
    {
        return false;
    }
    let Ok(current) = live.digest(&node.identity) else {
        return false;
    };
    let captured = digests.then(|| captured.digest(&node.identity).ok());
    versions
        .iter()
        .filter_map(ReadBaseline::whole_digest)
        .all(|expected| {
            current == expected
                && captured
                    .as_ref()
                    .is_none_or(|digest| digest.as_deref() == Some(expected))
        })
        && range_evidence::verify(live, &node.identity, versions, &current)
}

#[cfg(test)]
#[path = "_tests_/fingerprint_evidence_tests.rs"]
mod fingerprint_evidence_tests;
