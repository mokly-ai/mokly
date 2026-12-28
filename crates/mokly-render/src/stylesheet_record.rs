//! A stylesheet record keeps the read evidence of its own inputs. Private evidence grows through
//! a chain of shared context entries, and each entry stores only its added versions.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::Arc;

use mokly_css::types::Bundle;
use mokly_model::material::digest;
use mokly_source_interface::range_evidence;
use mokly_source_interface::read_evidence::ReadEvidence;
use mokly_source_interface::tree::SourceTree;

use crate::input_stamp::InputStamp;
use crate::source_paths::SOURCE_INPUT_PREFIX;
use crate::stylesheet_capture::Capture;
use crate::stylesheet_compiler::Compilation;
use crate::stylesheet_weight;

/// The added private read evidence of one PostCSS context.
pub(crate) struct ContextEvidence {
    /// Digest of the full evidence. A bundle with equal private evidence may reuse the entry.
    pub(crate) digest: String,
    /// The entry whose full evidence this entry extends.
    pub(crate) base: Option<Arc<ContextEvidence>>,
    /// Private input paths and versions that the base entry does not contain.
    pub(crate) evidence: ReadEvidence,
    pub(crate) stamp: InputStamp,
    consistent: bool,
    pub(crate) bytes: usize,
}

/// One stylesheet root's bundle with the stamp of its own inputs.
#[derive(Clone)]
pub(crate) struct Record {
    pub(crate) stamp: InputStamp,
    /// The series of expected writes that the compile itself made, by the logical name of the file.
    pub(crate) rewritten: BTreeMap<String, u64>,
    /// The bundle without the private read evidence of its context.
    bundle: Bundle,
    core_evidence: ReadEvidence,
    pub(crate) context: Option<Arc<ContextEvidence>>,
    consistent: bool,
    pub(crate) bytes: usize,
}

impl ContextEvidence {
    pub(crate) fn with_base(
        tree: &dyn SourceTree,
        root: &Path,
        digest: String,
        full_evidence: ReadEvidence,
        base: Option<Arc<ContextEvidence>>,
    ) -> Self {
        let evidence = delta_evidence(base.as_ref(), full_evidence);
        let mut stamp = InputStamp::default();
        let consistent = stamp_delta_evidence(tree, root, base.as_ref(), &evidence, &mut stamp);
        let bytes = size_of::<Self>()
            + digest.capacity()
            + evidence.retained_bytes()
            + stamp.retained_bytes();
        Self {
            digest,
            base,
            evidence,
            stamp,
            consistent,
            bytes,
        }
    }

    /// Visit this entry and each base without recursive calls.
    pub(crate) fn entries(&self) -> impl Iterator<Item = &Self> {
        std::iter::successors(Some(self), |entry| entry.base.as_deref())
    }

    /// The number of versions in the complete evidence.
    pub(crate) fn full_size(&self) -> usize {
        self.entries().map(|entry| entry.evidence.len()).sum()
    }

    /// Whether every version of this chain occurs in the supplied full evidence.
    pub(crate) fn is_subset_of(&self, full: &ReadEvidence) -> bool {
        self.entries().all(|entry| full.contains(&entry.evidence))
    }

    /// Whether the full evidence of this chain agrees.
    pub(crate) fn chain_consistent(&self) -> bool {
        self.entries().all(|entry| entry.consistent)
    }

    /// Retained entries in base-first order for validation, delivery, and charging.
    pub(crate) fn chain_arcs(context: &Arc<ContextEvidence>) -> Vec<Arc<ContextEvidence>> {
        let mut entries = Vec::new();
        let mut next = Some(context);
        while let Some(entry) = next {
            entries.push(entry.clone());
            next = entry.base.as_ref();
        }
        entries.reverse();
        entries
    }

    /// Restore exactly the private read evidence represented by this chain.
    pub(crate) fn append_full_evidence(&self, target: &mut ReadEvidence) {
        for entry in self.entries() {
            target.extend(entry.evidence.clone());
        }
    }
}

/// A final record can release a long base chain after store eviction.
impl Drop for ContextEvidence {
    fn drop(&mut self) {
        let mut next = self.base.take();
        while let Some(entry) = next {
            let Some(mut entry) = Arc::into_inner(entry) else {
                break;
            };
            next = entry.base.take();
        }
    }
}

impl Record {
    /// Stamp a new bundle. `context` returns the entry for the bundle's private evidence and its
    /// digest.
    pub(crate) fn new(
        tree: &dyn SourceTree,
        root: &Path,
        compiled: Compilation,
        context: impl FnOnce(String, ReadEvidence) -> Arc<ContextEvidence>,
    ) -> Self {
        let Compilation {
            mut bundle,
            capture:
                Capture {
                    mut stamp,
                    evidence: core_evidence,
                    consistent: captured_consistent,
                    rewritten,
                },
        } = compiled;
        let private = context_evidence(&mut bundle.read_evidence);
        let context = (!private.is_empty()).then(|| {
            let absent: String = private
                .absent
                .iter()
                .map(|path| format!("{path}\n"))
                .collect();
            let identity = format!("{:?}{absent}", private.inputs);
            context(digest(identity.as_bytes()), private)
        });
        for path in bundle.inputs.keys().chain(bundle.dependency_digests.keys()) {
            if !stamp.files.contains_key(&root.join(path)) {
                stamp.file(tree, root.join(path));
            }
        }
        for asset in bundle.assets.values() {
            for path in asset.input_paths() {
                stamp.asset(tree, root.join(path));
            }
        }
        stamp.directories(tree, root, &bundle.directories);
        let consistent = stamp_evidence(tree, root, &bundle.read_evidence, &mut stamp)
            && captured_consistent
            && stamp_evidence(tree, root, &core_evidence, &mut stamp);
        let rewritten_bytes = |path: &String| size_of::<(String, u64)>() + path.capacity();
        let bytes = size_of::<Self>()
            + stylesheet_weight::bundle(&bundle)
            + stamp.retained_bytes()
            + rewritten.keys().map(rewritten_bytes).sum::<usize>()
            + core_evidence.retained_bytes();
        Self {
            stamp,
            rewritten,
            bundle,
            core_evidence,
            context,
            consistent,
            bytes,
        }
    }

    /// Only a record whose own and context evidence agree may enter the shared store.
    pub(crate) fn shareable(&self) -> bool {
        self.consistent
            && self
                .context
                .as_ref()
                .is_none_or(|context| context.chain_consistent())
    }

    /// The read evidence of the record's own inputs.
    pub(crate) fn evidence(&self) -> &ReadEvidence {
        &self.bundle.read_evidence
    }

    /// Exact successful core reads remain separate from context-wide private evidence.
    pub(crate) fn core_evidence(&self) -> &ReadEvidence {
        &self.core_evidence
    }

    /// The bundle with its complete read evidence, as the inner bundler returned it.
    pub(crate) fn complete(&self) -> Bundle {
        let mut bundle = self.bundle.clone();
        if let Some(context) = &self.context {
            context.append_full_evidence(&mut bundle.read_evidence);
        }
        bundle
    }
}

/// Move the context evidence out of a bundle's evidence. Its own inputs carry the source prefix.
fn context_evidence(evidence: &mut ReadEvidence) -> ReadEvidence {
    let (own, private) = std::mem::take(&mut evidence.inputs)
        .into_iter()
        .partition(|(path, _)| path.starts_with(SOURCE_INPUT_PREFIX));
    evidence.inputs = own;
    ReadEvidence {
        coverage: evidence.coverage.clone(),
        inputs: private,
        absent: std::mem::take(&mut evidence.absent),
    }
}

/// Stamp every whole-file version, file identity, and absent candidate, and report whether the
/// versions agree.
fn stamp_evidence(
    tree: &dyn SourceTree,
    root: &Path,
    evidence: &ReadEvidence,
    stamp: &mut InputStamp,
) -> bool {
    let mut consistent = true;
    for (path, versions) in &evidence.inputs {
        let absolute = root.join(path);
        if versions.iter().any(|version| version.identity().is_some()) {
            stamp.identity(tree, absolute.clone());
            let current = stamp.identities.get(&absolute).and_then(Option::as_ref);
            consistent &= versions
                .iter()
                .filter_map(|version| version.identity())
                .all(|identity| current.is_some_and(|(_, object)| *object == identity.object));
        }
        let mut digests = versions.iter().filter_map(|version| version.whole_digest());
        if let Some(first) = digests.next() {
            consistent &= digests.all(|other| other == first);
            consistent &= range_evidence::verify(tree, &absolute, versions, first);
            let files = if stamp.unretained.contains_key(&absolute) {
                &mut stamp.unretained
            } else {
                &mut stamp.files
            };
            if let Some(previous) = files.insert(absolute, Some(first.into())) {
                consistent &= previous.as_deref() == Some(first);
            }
        } else {
            consistent = false;
        }
    }
    let absent = evidence.absent.iter().map(|path| root.join(path));
    stamp.absent.extend(absent);
    consistent
}

fn delta_evidence(base: Option<&Arc<ContextEvidence>>, mut full: ReadEvidence) -> ReadEvidence {
    if let Some(base) = base {
        for entry in base.entries() {
            full.remove(&entry.evidence);
        }
    }
    full
}

fn stamp_delta_evidence(
    tree: &dyn SourceTree,
    root: &Path,
    base: Option<&Arc<ContextEvidence>>,
    delta: &ReadEvidence,
    stamp: &mut InputStamp,
) -> bool {
    let Some(base) = base else {
        return stamp_evidence(tree, root, delta, stamp);
    };
    let mut full_paths = delta.clone();
    for (path, versions) in &mut full_paths.inputs {
        for entry in base.entries() {
            if let Some(earlier) = entry.evidence.inputs.get(path) {
                versions.extend(earlier.iter().cloned());
            }
        }
    }
    stamp_evidence(tree, root, &full_paths, stamp)
}

#[cfg(test)]
#[path = "_tests_/stylesheet_chain_drop_tests.rs"]
mod stylesheet_chain_drop_tests;
