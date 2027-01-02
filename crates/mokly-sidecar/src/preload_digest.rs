//! A page can show a value that a module of `NODE_OPTIONS` sets. So the files of the repository that
//! these modules load, and the versions of their packages, are an input of each render of their side.

use std::collections::{BTreeMap, BTreeSet};
use std::hash::{BuildHasher, RandomState};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock, PoisonError};
use std::{env, fs};

use mokly_model::material::digest;
use serde_json::{Value, json};

use crate::base_preloads::{PreloadAnswers, SideValue};
use crate::node_options::{NodeOptions, is_absolute};
use crate::pool_options::Launch;
use crate::preload_files::{manifest, package, packaged, place_in_packages, relative, tool};
use crate::preload_key::{PreloadKey, PreloadState};
use crate::preload_trial::TrialSide;
use crate::process_factory::NodeFactory;

/// The modules for each source root, from one lookup before its first process starts.
pub(super) type KnownPreloads = BTreeMap<PathBuf, Arc<OnceLock<Option<Arc<Preloads>>>>>;

/// What the processes of one source root load for `NODE_OPTIONS`.
pub(super) struct Preloads {
    installation: PathBuf,
    root: PathBuf,
    options: NodeOptions,
    answers: PreloadAnswers,
    /// The value of a base process, when the inherited one does not stay.
    value: Option<String>,
    files: Files,
    /// The key of the files as they were before the first process of the root.
    first: Option<String>,
    /// Whether a process of this run can have loaded something else than `first` tells.
    unknown: AtomicBool,
    /// A value that no other run has.
    run: u64,
}

/// The files that the modules load before the program of Mokly.
#[derive(Default)]
struct Files {
    /// The files of the repository.
    repository: BTreeSet<PathBuf>,
    /// The manifests of the packages.
    manifests: BTreeSet<PathBuf>,
}

impl NodeFactory {
    /// The part of the keys for a side in `launch.repository`, or `None` without such a module.
    pub(super) fn preload_key(&self, launch: &Launch) -> Option<PreloadKey> {
        let root = dunce::canonicalize(&launch.repository).ok()?;
        let node = Self::node(launch).ok()?;
        let known = self.known_preloads(&node, &launch.entry, &root)?;
        Some(PreloadKey::new(known))
    }

    /// Give a process of `root` the modules of its side.
    pub(super) fn preload_options(
        &self,
        command: &mut Command,
        node: &Path,
        entry: &Path,
        root: &Path,
    ) {
        // This reads the files of the modules before a process starts.
        let Some(known) = self.known_preloads(node, entry, root) else {
            return;
        };
        if let Some(value) = &known.value {
            command.env("NODE_OPTIONS", value);
        }
        if authored(&known.answers) {
            command.env("MOKLY_LATE_PRELOADS", "1");
        }
    }

    /// What the modules of `NODE_OPTIONS` give for a source root, or `None` without a module that
    /// moves a key. Only a name that can give a file of the repository, or that a base cannot find,
    /// needs a Node process.
    fn known_preloads(&self, node: &Path, entry: &Path, root: &Path) -> Option<Arc<Preloads>> {
        let known = {
            let mut roots = self.preloads.lock().unwrap_or_else(PoisonError::into_inner);
            Arc::clone(roots.entry(root.into()).or_default())
        };
        let known = known
            .get_or_init(|| self.find_preloads(TrialSide { node, entry, root }))
            .clone()?;
        // A process loads a file once, and this call comes before and after each start of one.
        known.check();
        Some(known)
    }

    fn find_preloads(&self, side: TrialSide<'_>) -> Option<Arc<Preloads>> {
        let installation = dunce::canonicalize(self.installation.as_deref()?).ok()?;
        let options = NodeOptions::parse(env::var("NODE_OPTIONS").ok()?)?;
        let names = options.preloads.iter().map(|preload| preload.name.as_str());
        let tools: Vec<_> = (names.clone().map(|name| tool(&installation, name))).collect();
        let base = side.root != installation;
        let known = tools.iter().all(Option::is_some);
        let mut files = Files::default();
        for file in tools.iter().flatten() {
            files.manifests.extend(manifest(file));
        }
        if known && (!base || names.clone().all(is_absolute)) {
            let answers = PreloadAnswers::default();
            let preloads = Preloads::new(installation, side.root, options, answers, files);
            return preloads.first.is_some().then(|| Arc::new(preloads));
        }
        let working = (base && !known)
            .then(|| self.known_preloads(side.node, side.entry, &installation))
            .flatten();
        let loaded = working.map(|known| known.files.repository.iter().cloned().collect());
        let answers =
            self.preload_answers(side, &options, &installation, loaded.unwrap_or_default());
        let unknown = answers.is_none();
        let answers = answers.unwrap_or_default();
        let authored = authored(&answers);
        let changed =
            (answers.modules.iter()).any(|module| module.absent || module.address.is_some());
        let inherited = |loads| SideValue { text: None, loads };
        let value = if !(authored || base && changed) {
            Some(inherited(Some(BTreeSet::new())))
        } else if base {
            self.base_value(side, &options, &answers)
        } else {
            Some(inherited(self.recorded(
                side,
                &answers.record,
                options.text(),
            )))
        };
        let (text, loads) = value.map_or((None, None), |value| (value.text, value.loads));
        let complete = loads.is_some();
        let own = side
            .entry
            .parent()
            .and_then(|own| dunce::canonicalize(own).ok());
        // A tool keeps its cache in the folder for temporary files, which can be in the repository.
        let temporary = dunce::canonicalize(env::temp_dir()).ok();
        let other: Vec<_> = [own, temporary].into_iter().flatten().collect();
        let other = other
            .iter()
            .filter(|folder| !side.root.starts_with(folder) && !installation.starts_with(folder));
        for file in loads.into_iter().flatten() {
            if other.clone().any(|folder| file.starts_with(folder)) {
                continue;
            }
            match relative(&[side.root, &installation], &file) {
                Some(path) if !packaged(path) => files.repository.extend([file]),
                _ => files.manifests.extend(manifest(&file)),
            }
        }
        files.repository.extend(answers.ignored.iter().cloned());
        let tools = answers
            .modules
            .iter()
            .filter_map(|module| module.tool.as_deref());
        files.manifests.extend(tools.filter_map(manifest));
        let mut preloads = Preloads::new(installation, side.root, options, answers, files);
        preloads.value = text;
        preloads.unknown = AtomicBool::new(unknown || !complete);
        Some(Arc::new(preloads))
    }
}

impl Preloads {
    fn new(
        installation: PathBuf,
        root: &Path,
        options: NodeOptions,
        answers: PreloadAnswers,
        files: Files,
    ) -> Self {
        let mut preloads = Self {
            installation,
            root: root.into(),
            options,
            answers,
            value: None,
            files,
            first: None,
            unknown: AtomicBool::new(false),
            run: RandomState::new().hash_one(0),
        };
        preloads.first = preloads.key();
        preloads
    }

    /// After an edit, nobody knows which bytes a render saw, also when the old bytes come back.
    fn check(&self) {
        if self.key() != self.first {
            self.unknown.store(true, Ordering::Relaxed);
        }
    }

    /// The names with their order, option, and query, the repository files with their bytes, and the
    /// versions of the packages. It is `None` without any of them.
    fn key(&self) -> Option<String> {
        let path = |file: &Path| {
            // An absolute name can give the working file on each side.
            let roots = [self.root.as_path(), &self.installation];
            relative(&roots, file).unwrap_or(file).to_owned()
        };
        let file = |at: usize| self.answers.modules.get(at)?.file.as_deref();
        let names: Vec<Value> = (self.options.preloads.iter().enumerate())
            .filter_map(|(at, preload)| {
                let (place, end) = match file(at) {
                    // A module can read the end of its address, and Node loads it again for another
                    // one.
                    Some(file) => (path(file), preload.name.find(['?', '#'])),
                    None => (place_in_packages(&preload.name)?.into(), None),
                };
                Some(json!([
                    preload.kind,
                    place,
                    end.map(|at| &preload.name[at..])
                ]))
            })
            .collect();
        let named = self
            .answers
            .modules
            .iter()
            .filter_map(|module| module.file.as_ref());
        let files: BTreeSet<_> = (self.files.repository.iter().chain(named))
            .filter_map(|file| Some((path(file), digest(&fs::read(file).ok()?))))
            .collect();
        let packages: BTreeSet<_> = self.files.manifests.iter().filter_map(package).collect();
        let empty = names.is_empty() && files.is_empty() && packages.is_empty();
        let key = json!([names, files, packages]);
        (!empty).then(|| digest(key.to_string().as_bytes()))
    }
}

impl PreloadState for Preloads {
    /// No other run and no other side can use a render with unknown files.
    fn digest(&self) -> Option<String> {
        if self.unknown.load(Ordering::Relaxed) {
            return Some(digest(self.run.to_string().as_bytes()));
        }
        self.first.clone()
    }
}

/// Whether a name gives a file of the repository.
fn authored(answers: &PreloadAnswers) -> bool {
    answers.modules.iter().any(|module| module.file.is_some())
}

#[cfg(test)]
#[path = "_tests_/preload_digest_tests.rs"]
mod preload_digest_tests;
