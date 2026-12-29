//! Generation-owned compact facts and reverse invalidation in the current graph.

use std::collections::{BTreeMap, BTreeSet};
use std::mem::size_of;

use serde_json::to_vec;
use sha2::{Digest, Sha256};

use crate::render_closure::{Parts, Records};
use crate::render_preparation::{Common, Prepared};

#[derive(Clone, Debug)]
pub(crate) struct Facts {
    modules: Vec<(String, [u8; 32])>,
    /// The common closure root of each exporter, in module order.
    commons: Vec<(String, CommonRoot)>,
    shared: [u8; 32],
    /// The closure digest of each named renderer and preview root, in root order.
    roots: Vec<(String, [u8; 32])>,
}

/// The owned common closure root of one exporter.
#[derive(Clone, Debug, Eq, PartialEq)]
enum CommonRoot {
    /// The renderer of the exporter's part, if its part names one.
    Renderer(Option<String>),
    /// The selected preview of a story, if present.
    Preview(Option<String>),
}

impl CommonRoot {
    fn new(common: Common<'_>) -> Self {
        match common {
            Common::Renderer(root) => Self::Renderer(root.map(str::to_owned)),
            Common::Preview(root) => Self::Preview(root.map(str::to_owned)),
        }
    }

    fn root(&self) -> Option<&str> {
        match self {
            Self::Renderer(root) | Self::Preview(root) => root.as_deref(),
        }
    }

    fn heap_bytes(&self) -> usize {
        match self {
            Self::Renderer(root) | Self::Preview(root) => root.as_ref().map_or(0, String::capacity),
        }
    }
}

impl Facts {
    pub(crate) fn new(
        prepared: &Prepared<'_>,
        renderers: &BTreeMap<&str, Parts<'_>>,
        previews: &BTreeMap<&str, Parts<'_>>,
    ) -> serde_json::Result<Self> {
        let records = &prepared.records;
        let modules = records
            .modules
            .iter()
            .map(|(path, record)| ((*path).to_owned(), module(records, path, record)))
            .collect();
        let commons = prepared
            .exporters()
            .map(|exporter| (exporter.path.to_owned(), CommonRoot::new(exporter.common)))
            .collect();
        let roots = renderers
            .iter()
            .chain(previews)
            .map(|(&root, parts)| Ok((root.to_owned(), common(root, parts)?)))
            .collect::<serde_json::Result<BTreeMap<_, _>>>()?;
        Ok(Self {
            modules,
            commons,
            shared: Sha256::digest(prepared.shared.as_bytes()).into(),
            roots: roots.into_iter().collect(),
        })
    }

    /// Removed edges change their current importer record, so no prior reverse graph is needed.
    pub(crate) fn affected<'a>(
        &'a self,
        previous: &Self,
        graph: &'a BTreeMap<String, Vec<String>>,
    ) -> BTreeSet<&'a str> {
        let mut before = previous.modules.iter().peekable();
        let mut pending = Vec::new();
        for (module, fact) in &self.modules {
            while before.peek().is_some_and(|(name, _)| name < module) {
                before.next();
            }
            if !before
                .peek()
                .is_some_and(|(name, value)| name == module && value == fact)
            {
                pending.push(module.as_str());
            }
        }
        if pending.is_empty() {
            return BTreeSet::new();
        }
        let mut reverse: BTreeMap<&str, Vec<&str>> = BTreeMap::new();
        for (module, imports) in graph {
            for import in imports {
                reverse.entry(import).or_default().push(module);
            }
        }
        let mut affected = BTreeSet::new();
        while let Some(module) = pending.pop() {
            if affected.insert(module)
                && let Some(importers) = reverse.get(module)
            {
                pending.extend(importers);
            }
        }
        affected
    }

    /// Shared records must agree before any previous key can be reused.
    pub(crate) fn same_shared(&self, previous: &Self) -> bool {
        self.shared == previous.shared
    }

    /// The exporter must still use the same renderer or preview closure.
    pub(crate) fn same_common(&self, previous: &Self, module: &str, closure: Common<'_>) -> bool {
        let current = CommonRoot::new(closure);
        previous.common(module) == Some(&current)
            && current
                .root()
                .is_none_or(|root| self.root(root) == previous.root(root))
    }

    fn common(&self, module: &str) -> Option<&CommonRoot> {
        let index = self
            .commons
            .binary_search_by(|(name, _)| name.as_str().cmp(module))
            .ok()?;
        Some(&self.commons[index].1)
    }

    fn root(&self, root: &str) -> Option<[u8; 32]> {
        let index = self
            .roots
            .binary_search_by(|(name, _)| name.as_str().cmp(root))
            .ok()?;
        Some(self.roots[index].1)
    }

    /// Heap capacities; the owning lazy cell accounts for the inline facts storage.
    pub(crate) fn heap_bytes(&self) -> usize {
        self.modules.capacity() * size_of::<(String, [u8; 32])>()
            + self
                .modules
                .iter()
                .map(|(path, _)| path.capacity())
                .sum::<usize>()
            + self.commons.capacity() * size_of::<(String, CommonRoot)>()
            + self
                .commons
                .iter()
                .map(|(path, root)| path.capacity() + root.heap_bytes())
                .sum::<usize>()
            + self.roots.capacity() * size_of::<(String, [u8; 32])>()
            + self
                .roots
                .iter()
                .map(|(root, _)| root.capacity())
                .sum::<usize>()
    }
}

/// Hash precisely one module's encoded record, attributed bindings, and present chain records.
fn module(records: &Records<'_>, path: &str, record: &[u8]) -> [u8; 32] {
    let mut hash = Sha256::new();
    field(&mut hash, record);
    let bindings = records.bindings.get(path).map_or(&[][..], Vec::as_slice);
    hash.update((bindings.len() as u64).to_be_bytes());
    for binding in bindings {
        field(&mut hash, binding);
    }
    for name in records.chains.get(path).into_iter().flatten() {
        if let Some(record) = records.resolution.get(name.as_str()) {
            field(&mut hash, record);
        }
    }
    hash.finalize().into()
}

/// The selected root participates even when two roots reach the same unchanged records.
fn common(root: &str, parts: &Parts<'_>) -> serde_json::Result<[u8; 32]> {
    let empty = Parts::empty();
    let key = parts.key(&empty, "");
    Ok(Sha256::digest(to_vec(&(root, key.0))?).into())
}

fn field(hash: &mut Sha256, bytes: &[u8]) {
    hash.update((bytes.len() as u64).to_be_bytes());
    hash.update(bytes);
}
