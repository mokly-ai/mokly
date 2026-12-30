//! Report actual head imports that a later Git base cannot load.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use mokly_catalogue::config::relative;
use mokly_catalogue::config_types::{ResolvedConfig, SourcePackage};
use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_css::dependencies::ImportKind;
use mokly_css::resolution::Resolution;
use mokly_git::identity::RepoPath;
use mokly_git::repository::{ClassifiedPath, Repository, WorkingPathStatus};
use mokly_graph::comparison_input::ModuleImports;
use mokly_graph::types::RenderGeneration;
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::error::{Error, GitResult, Result};

pub(crate) fn warnings(
    repository: &dyn Repository,
    config: &ResolvedConfig,
    head: &dyn RenderGeneration,
) -> Result<Vec<Warning>> {
    let Some(imports) = head.module_imports() else {
        return Ok(Vec::new());
    };
    let configured = configured_modules(config, &imports);
    let mut loaded = loaded_paths(&imports);
    loaded.extend(
        configured
            .iter()
            .map(|path| (path.as_str(), ImportKind::Configured)),
    );
    let resolution = working_layout(config);
    let root = &config.repo_root;
    let packages: BTreeMap<_, _> = loaded
        .iter()
        .filter(|(_, kind)| **kind == ImportKind::NodePackage)
        .map(|(&path, _)| {
            let named = root.join(path);
            let target = imports
                .tree
                .project(&named)
                .ok()
                .flatten()
                .and_then(|node| {
                    let target = relative(&node.identity, root);
                    (target != path && repository_path(&target).is_some()).then_some(target)
                });
            let source = resolution
                .workspace_source(imports.tree, root, &named)
                .map(|source| relative(&source, root));
            (path, PackagePaths { target, source })
        })
        .collect();
    let links: BTreeSet<_> = imports
        .javascript
        .iter()
        .flat_map(|generation| &generation.import_links)
        .chain(imports.stylesheet_links)
        .map(String::as_str)
        .collect();
    let candidates: BTreeSet<_> = loaded
        .keys()
        .copied()
        .chain(links.iter().copied())
        .chain(packages.values().flat_map(|paths| {
            [paths.target.as_deref(), paths.source.as_deref()]
                .into_iter()
                .flatten()
        }))
        .collect();
    let (names, paths): (Vec<_>, Vec<_>) = candidates
        .into_iter()
        .filter_map(|path| repository_path(path).map(|query| (path, query)))
        .unzip();
    if paths.is_empty() {
        return Ok(Vec::new());
    }
    let statuses = match repository.working_path_statuses(&paths).base() {
        Ok(statuses) => names.into_iter().zip(statuses).collect::<BTreeMap<_, _>>(),
        Err(Error::Cancelled) => return Err(Error::Cancelled),
        Err(error) => {
            tracing::debug!(%error, "ignored module check could not read Git's working path statuses");
            return Ok(Vec::new());
        }
    };
    let subject = WarningSubject::Configuration(
        config
            .file
            .strip_prefix(&config.repo_root)
            .ok()
            .or_else(|| config.file.file_name().map(Path::new))
            .unwrap_or_else(|| Path::new("mokly.config.json"))
            .to_string_lossy()
            .replace('\\', "/"),
    );
    let mut warnings = BTreeMap::new();
    let mut add = |path, kind, named| {
        let Some(classified) = statuses.get(path) else {
            return;
        };
        warnings
            .entry(&classified.name)
            .and_modify(|(shown, present, by): &mut (&str, ImportKind, &str)| {
                if path == classified.name.as_str() {
                    *shown = path;
                }
                if kind > *present {
                    (*present, *by) = (kind, named);
                }
            })
            .or_insert((path, kind, named));
    };
    for (named, kind) in loaded {
        let package = packages.get(named);
        if let Some(source) = package.and_then(|paths| paths.source.as_deref())
            && matches!(
                statuses.get(source),
                Some(ClassifiedPath {
                    status: WorkingPathStatus::Tracked | WorkingPathStatus::Untracked,
                    ..
                })
            )
        {
            continue;
        }
        let target = package.and_then(|paths| paths.target.as_deref());
        for path in std::iter::once(named).chain(target) {
            add(path, kind, named);
        }
    }
    for link in links {
        let status = statuses.get(link).map(|path| &path.status);
        if status == Some(&WorkingPathStatus::Ignored) {
            add(link, ImportKind::File, link);
        }
    }
    Ok(warnings
        .into_values()
        .filter_map(|(path, kind, named)| {
            let status = &statuses.get(path)?.status;
            let hint = (*status == WorkingPathStatus::Ignored
                && matches!(kind, ImportKind::Package | ImportKind::NodePackage))
            .then(|| resolution.workspace_override_hint(imports.tree, root, &root.join(named)))
            .flatten();
            message(path, status, hint.as_deref()).map(|message| Warning {
                code: "ignored-module",
                subject: subject.clone(),
                message,
            })
        })
        .collect())
}

/// The text of the warning of one loaded module, or none for a tracked or an
/// untracked path. The module path, the directory of a nested repository or a
/// submodule, and the package of the hint are input that prints with each
/// control character escaped.
fn message(path: &str, status: &WorkingPathStatus, hint: Option<&str>) -> Option<MessageText> {
    let reason = match status {
        WorkingPathStatus::Tracked | WorkingPathStatus::Untracked => return None,
        WorkingPathStatus::Ignored => MessageText::from(fixed!("is ignored by Git")),
        WorkingPathStatus::NestedRepository(directory) => {
            MessageText::from(fixed!("is inside the nested repository "))
                .escaped_input(directory.as_str(), Escape::Controls)
        }
        WorkingPathStatus::Submodule(directory) => {
            MessageText::from(fixed!("is inside the submodule "))
                .escaped_input(directory.as_str(), Escape::Controls)
        }
    };
    let mut message = MessageText::from(fixed!("module "))
        .escaped_input(path, Escape::Controls)
        .fixed(fixed!(" "))
        .append(reason)
        .fixed(fixed!(", so a later base cannot load it"));
    if let Some(package) = hint {
        message.push_fixed(fixed!("; set moduleResolution.sourcePackages for "));
        message.push_escaped_input(package, Escape::Controls);
    }
    Some(message)
}

struct PackagePaths {
    target: Option<String>,
    source: Option<String>,
}

fn repository_path(path: &str) -> Option<RepoPath> {
    if Path::new(path).is_absolute() || path.split('/').any(|part| part == "node_modules") {
        return None;
    }
    RepoPath::parse(path).ok()
}

fn loaded_paths<'a>(imports: &ModuleImports<'a>) -> BTreeMap<&'a str, ImportKind> {
    let javascript = imports.javascript.into_iter().flat_map(|generation| {
        let values = generation.value_imports.values().flatten();
        generation
            .modules
            .values()
            .flatten()
            .chain(values)
            .map(|path| {
                let kind = if generation.package_imports.contains(path) {
                    ImportKind::Package
                } else {
                    ImportKind::File
                };
                (path, kind)
            })
    });
    let stylesheets = imports
        .stylesheet_inputs
        .iter()
        .map(|(path, kind)| (path, *kind));
    let mut paths = BTreeMap::<_, ImportKind>::new();
    for (path, kind) in javascript.chain(stylesheets) {
        if repository_path(path).is_some() {
            paths
                .entry(path.as_str())
                .and_modify(|current| *current = (*current).max(kind))
                .or_insert(kind);
        }
    }
    paths
}

/// The renderers and PostCSS modules that the head loaded, under their configured
/// paths and their link targets. The head compiles every configured renderer, and
/// a folder graph leaves out the modules of a renderer that does not compile.
fn configured_modules(config: &ResolvedConfig, imports: &ModuleImports<'_>) -> BTreeSet<String> {
    let mut paths = BTreeSet::new();
    for (index, part) in config.parts().iter().enumerate() {
        let renderer = part
            .renderer
            .as_ref()
            .zip(config.part_renderer(index))
            .filter(|_| imports.javascript.is_some());
        let postcss = part
            .postcss
            .as_ref()
            .zip(config.part_postcss(index))
            .filter(|(_, target)| imports.stylesheet_inputs.contains_key(*target));
        for (setting, target) in renderer.into_iter().chain(postcss) {
            paths.extend(config.part_repository_path(index, setting));
            paths.insert(target.to_owned());
        }
    }
    paths
}

fn working_layout(config: &ResolvedConfig) -> Resolution {
    let source_packages = config.source_packages().map(|entries| {
        entries
            .iter()
            .map(|(name, entry)| {
                let folders = match entry {
                    SourcePackage::Disabled => None,
                    SourcePackage::Folders(folders) => Some(folders.clone()),
                };
                (name.clone(), folders)
            })
            .collect()
    });
    Resolution {
        extensions: config
            .input
            .module_resolution
            .as_ref()
            .and_then(|options| options.resolve_extensions.clone())
            .unwrap_or_default(),
        source_packages: source_packages.into_iter().collect(),
        ..Resolution::default()
    }
}

#[cfg(test)]
#[path = "_tests_/ignored_modules_tests.rs"]
mod ignored_modules_tests;
