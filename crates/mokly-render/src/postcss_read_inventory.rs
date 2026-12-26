//! Select read witnesses without changing plugin privacy or catalogue membership.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::{Arc, Condvar, Mutex, MutexGuard};

use mokly_catalogue::config::{normalize, relative};
use mokly_sidecar::postcss_evidence::{Evidence, Read};
use mokly_source_interface::read_evidence::{ReadBaseline, ReadEvidence};
use mokly_source_interface::tree::SourceTree;

use crate::postcss_inventory::Inventory;
use crate::postcss_read_names::{
    file_identity, linked_source, logical, mapped_read, private_alias,
};
use crate::side::SideInputs;
use crate::source_paths::SOURCE_INPUT_PREFIX;

/// The late digests of one context's modules and other private reads. The attempt's tree
/// keeps each answer, so a context hashes each input once, outside the map lock.
#[derive(Default)]
pub(crate) struct ModuleDigests(Mutex<BTreeMap<String, Arc<ModuleCell>>>);

struct ModuleCell {
    state: Mutex<ModuleState>,
    ready: Condvar,
}

enum ModuleState {
    Running,
    Ready(String),
    Failed,
}

/// Releases a module's waiters even when its owner unwinds before publishing a result.
struct ModuleOwner<'a> {
    digests: &'a ModuleDigests,
    name: &'a str,
    cell: &'a Arc<ModuleCell>,
}

impl Drop for ModuleOwner<'_> {
    fn drop(&mut self) {
        let failed = {
            let mut state = self
                .cell
                .state
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            if matches!(&*state, ModuleState::Ready(_)) {
                false
            } else {
                *state = ModuleState::Failed;
                true
            }
        };
        if failed {
            let mut known = self.digests.known();
            if known
                .get(self.name)
                .is_some_and(|current| Arc::ptr_eq(current, self.cell))
            {
                known.remove(self.name);
            }
        }
        self.cell.ready.notify_all();
    }
}

impl ModuleDigests {
    fn late(&self, tree: &dyn SourceTree, root: &Path, name: &str) -> Option<String> {
        let (cell, owner) = {
            let mut known = self.known();
            match known.get(name) {
                Some(cell) => (cell.clone(), false),
                None => {
                    let cell = Arc::new(ModuleCell {
                        state: Mutex::new(ModuleState::Running),
                        ready: Condvar::new(),
                    });
                    known.insert(name.into(), cell.clone());
                    (cell, true)
                }
            }
        };
        if !owner {
            let mut state = cell.state.lock().unwrap_or_else(|error| error.into_inner());
            loop {
                match &*state {
                    ModuleState::Running => {
                        state = cell
                            .ready
                            .wait(state)
                            .unwrap_or_else(|error| error.into_inner());
                    }
                    ModuleState::Ready(digest) => return Some(digest.clone()),
                    ModuleState::Failed => return None,
                }
            }
        }
        let _owner = ModuleOwner {
            digests: self,
            name,
            cell: &cell,
        };
        let digest = tree
            .project(&root.join(name))
            .ok()
            .flatten()
            .and_then(|node| tree.digest(&node.identity).ok());
        {
            let mut state = cell.state.lock().unwrap_or_else(|error| error.into_inner());
            *state = match &digest {
                Some(digest) => ModuleState::Ready(digest.clone()),
                None => ModuleState::Failed,
            };
        }
        digest
    }

    fn known(&self) -> MutexGuard<'_, BTreeMap<String, Arc<ModuleCell>>> {
        self.0.lock().unwrap_or_else(|error| error.into_inner())
    }
}

pub(crate) fn collect(
    tree: &dyn SourceTree,
    root: &Path,
    side: &SideInputs,
    inventory: &Inventory,
    evidence: &Evidence,
    digests: &ModuleDigests,
) -> ReadEvidence {
    let mut result = ReadEvidence {
        absent: evidence
            .absent
            .iter()
            .filter_map(|file| logical(file, side))
            .collect(),
        ..Default::default()
    };
    for (path, digest) in &inventory.inputs {
        result.insert(
            format!("{SOURCE_INPUT_PREFIX}{path}"),
            ReadBaseline::Late(digest.clone()),
        );
    }
    let modules: BTreeSet<_> = evidence
        .modules
        .iter()
        .filter_map(|file| logical(file, side))
        .collect();
    let unknown: Vec<_> = {
        let known = digests.known();
        modules
            .iter()
            .filter(|name| !known.contains_key(name.as_str()))
            .map(|name| root.join(name))
            .collect()
    };
    tree.hint_projections(&unknown);
    for name in &modules {
        if let Some(digest) = digests.late(tree, root, name) {
            result.insert(name.clone(), ReadBaseline::Late(digest));
        }
    }
    for read in &evidence.reads {
        let (path, baseline) = match read {
            Read::WholeFile {
                path,
                digest,
                identity,
            } => (
                path,
                match identity {
                    Some(identity) => ReadBaseline::ObservedFile {
                        digest: digest.clone(),
                        identity: file_identity(identity),
                    },
                    None => ReadBaseline::ObservedWholeFile(digest.clone()),
                },
            ),
            Read::ByteRange {
                path,
                digest,
                offset,
                length,
                requested,
                identity,
            } => (
                path,
                ReadBaseline::ObservedRange {
                    offset: *offset,
                    length: *length,
                    requested: *requested,
                    digest: digest.clone(),
                    identity: identity.as_ref().map(file_identity),
                },
            ),
        };
        let physical = normalize(Path::new(path));
        let inventoried = physical
            .starts_with(&side.source_root)
            .then(|| relative(&physical, &side.source_root))
            .filter(|name| inventory.inputs.contains_key(name));
        if let Some(name) = &inventoried {
            result.insert(format!("{SOURCE_INPUT_PREFIX}{name}"), baseline.clone());
        }
        let name = logical(path, side);
        if let Some(name) = &name
            && modules.contains(name)
        {
            result.insert(name.clone(), baseline);
            continue;
        }
        if inventoried.is_some() {
            continue;
        }
        let name = linked_source(tree, root, side, &physical, &baseline).or_else(|| {
            let name = private_alias(&physical, side).or(name)?;
            mapped_read(tree, root, side, &name, &baseline).then_some(name)
        });
        if let Some(name) = name {
            if let Some(digest) = digests.late(tree, root, &name) {
                result.insert(name.clone(), ReadBaseline::Late(digest));
            }
            result.insert(name, baseline);
        }
    }
    result
}

#[cfg(test)]
#[path = "_tests_/postcss_read_inventory_tests.rs"]
mod postcss_read_inventory_tests;

#[cfg(test)]
#[path = "_tests_/postcss_module_digest_tests.rs"]
mod postcss_module_digest_tests;

#[cfg(test)]
#[path = "_tests_/postcss_module_flight_tests.rs"]
mod postcss_module_flight_tests;

#[cfg(test)]
#[path = "_tests_/postcss_private_read_tests.rs"]
mod postcss_private_read_tests;

#[cfg(test)]
#[path = "_tests_/postcss_module_hint_tests.rs"]
mod postcss_module_hint_tests;
