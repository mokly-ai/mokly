//! The resolution inputs of a bundle, named for the watch plan of Serve.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use mokly_catalogue::config::relative;
use mokly_catalogue::template_imports::TemplateFolder;
use mokly_sidecar::results;
use mokly_source_interface::error;
use mokly_source_interface::tree::SourceTree;

use crate::bundle::BundleState;
use crate::error::{InternalError, Result};
use crate::input_stamp::InputStamp;
use crate::listed_projections::ListedProjections;
use crate::physical_inputs;
use crate::runtime::Runtime;
use crate::side::{SideInputs, dependency_roots};
use crate::template_lookups::TemplateLookup;
use crate::watch_mapping::{self, Name, Reads};

/// The logical names of the resolution files of a bundle, and of its candidate Storybook folders
/// with the links on their way.
pub(crate) struct Lookups {
    files: BTreeSet<String>,
    folders: BTreeSet<String>,
}

impl Lookups {
    /// Each name with the rule that its watch follows.
    pub(crate) fn names(&self) -> impl Iterator<Item = Name<'_>> {
        let folders = self.folders.iter().map(Name::folder);
        self.files.iter().map(Name::from).chain(folders)
    }
}

/// Resolution files, consumed-module directories, and the dependency folder of each.
pub(crate) struct BundleWatch {
    pub(crate) files: BTreeSet<String>,
    pub(crate) directories: BTreeMap<String, BTreeSet<String>>,
    /// The folders of each lookup of a template import.
    pub(crate) templates: BTreeMap<String, Vec<TemplateFolder>>,
    pub(crate) roots: BTreeMap<String, PathBuf>,
    /// The real path of each file and directory at the mapping, or none for an absent one.
    pub(crate) targets: BTreeMap<String, Option<PathBuf>>,
}

/// Map the recorded names for this delivery. A runtime without watch mapping keeps them.
/// `result` holds the states that the sidecar gave with the bundle, and the layout files that
/// changed after its lookups.
pub(crate) fn inputs(
    runtime: &Runtime,
    side: &SideInputs,
    bundle: &BundleState,
    result: Option<&results::Bundle>,
) -> Result<BundleWatch> {
    let files = files(runtime, &bundle.stamp, &bundle.repository);
    let directories = directories(bundle);
    if !runtime.watch_stylesheets {
        let Lookups { mut files, folders } = files;
        files.extend(folders);
        return Ok(BundleWatch {
            files,
            directories,
            templates: BTreeMap::new(),
            roots: BTreeMap::new(),
            targets: BTreeMap::new(),
        });
    }
    let limited = bundle.stamp.limited();
    let reads = runtime.read_states.as_deref().map(|states| Reads {
        states,
        consumed: result.and_then(|result| result.read_states.as_ref()),
        failed: Some(&limited),
        moved: physical_inputs::moved_links(
            &bundle.reuse_evidence,
            runtime.physical_inputs.as_ref(),
        ),
        replaced: result
            .and_then(|result| result.compiled.vite.as_ref())
            .into_iter()
            .flat_map(|vite| vite.changed_layouts.keys().map(String::as_str))
            .collect(),
    });
    match mapped(
        runtime,
        side,
        &bundle.repository,
        &files,
        &directories,
        &bundle.stamp.templates,
        reads.as_ref(),
    ) {
        Ok(watch) => Ok(watch),
        Err(source) => Err(InternalError::Source { source }.into()),
    }
}

fn mapped(
    runtime: &Runtime,
    side: &SideInputs,
    repository: &Path,
    files: &Lookups,
    directories: &BTreeMap<String, BTreeSet<String>>,
    lookups: &[TemplateLookup],
    reads: Option<&Reads<'_>>,
) -> error::Result<BundleWatch> {
    let bounds = [repository.into()]
        .into_iter()
        .chain(dependency_roots(side));
    let sources = ListedProjections::new(runtime.inventory_tree.clone(), bounds);
    let (mapped, mut targets) =
        watch_mapping::targeted(files.names(), repository, side, &sources, reads)?;
    let mut roots = mapped.dependency_roots;
    let mut physical: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();
    for (directory, names) in directories {
        let (inputs, found) =
            watch_mapping::targeted([directory], repository, side, &sources, None)?;
        roots.extend(inputs.dependency_roots);
        targets.extend(found);
        for path in inputs.files {
            physical
                .entry(path)
                .or_default()
                .extend(names.iter().cloned());
        }
    }
    let mut templates: BTreeMap<String, Vec<TemplateFolder>> = BTreeMap::new();
    for lookup in lookups {
        let mapped = watch_mapping::inputs([&lookup.name], repository, side, &sources, None)?;
        for start in &mapped.files {
            for folder in template_folders(lookup, &sources, &repository.join(start)) {
                let name = relative(&folder.start.join(&folder.below), repository);
                if let Some(root) = mapped.dependency_roots.get(start) {
                    roots.insert(name.clone(), root.clone());
                }
                templates.entry(name).or_default().push(folder);
            }
        }
    }
    Ok(BundleWatch {
        files: mapped.files,
        directories: physical,
        templates,
        roots,
        targets,
    })
}

/// The folders of a lookup below its real first folder, which can be gone.
fn template_folders(
    lookup: &TemplateLookup,
    sources: &dyn SourceTree,
    start: &Path,
) -> Vec<TemplateFolder> {
    match sources.project(start) {
        Ok(node) if node.as_ref().is_none_or(|node| node.identity == start) => {
            lookup.folders(sources, start).unwrap_or_default()
        }
        _ => Vec::new(),
    }
}

/// The logical name of each resolution file of a bundle.
pub(crate) fn files(runtime: &Runtime, stamp: &InputStamp, repository: &Path) -> Lookups {
    let links = runtime.folder_links.as_ref();
    let links = links.map(|links| links.paths(stamp.storybook_setups.keys()));
    let folders = stamp.storybook_setups.keys();
    let folders = folders.chain(links.iter().flatten());
    let env = stamp.vite_env.iter().filter(|input| input.render);
    Lookups {
        files: stamp
            .files
            .keys()
            .filter_map(|path| logical(path, repository))
            .chain(env.map(|input| input.name.clone()))
            .collect(),
        folders: folders
            .filter_map(|path| logical(path, repository))
            .collect(),
    }
}

fn directories(bundle: &BundleState) -> BTreeMap<String, BTreeSet<String>> {
    bundle.stamp.directory_names(&bundle.repository)
}

impl InputStamp {
    /// The logical name of each membership directory, with its recorded file names.
    pub(crate) fn directory_names(&self, repository: &Path) -> BTreeMap<String, BTreeSet<String>> {
        self.memberships
            .iter()
            .filter_map(|(path, names)| {
                let names = names
                    .iter()
                    .flatten()
                    .map(|name| name.to_string_lossy().into_owned())
                    .collect();
                Some((logical(path, repository)?, names))
            })
            .collect()
    }
}

fn logical(path: &Path, repository: &Path) -> Option<String> {
    path.strip_prefix(repository)
        .ok()
        .map(|path| path.to_string_lossy().replace('\\', "/"))
}
