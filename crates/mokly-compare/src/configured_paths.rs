//! Find the modules, and the paths through links, that the configuration names.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use mokly_catalogue::config::{normalize, relative};
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_git::identity::RepoPath;
use mokly_graph::comparison_input::ModuleImports;
use mokly_graph::types::RenderGeneration;
use mokly_source_interface::tree::{FileKind, LINK_LIMIT, SourceTree};

/// The renderers and PostCSS modules that the head loaded, under their configured
/// paths and their link targets. The head compiles every configured renderer, and
/// a folder graph leaves out the modules of a renderer that does not compile.
pub(crate) fn configured_modules(
    config: &ResolvedConfig,
    imports: &ModuleImports<'_>,
) -> BTreeSet<String> {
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

/// Each path by which a root or a named Storybook folder is reached through a link, with the
/// files that Mokly reads below it. Git for Windows reads a junction as a folder, so only the
/// files tell whether it ignores one.
pub(crate) fn configured_links(
    config: &ResolvedConfig,
    head: &dyn RenderGeneration,
    tree: &dyn SourceTree,
) -> BTreeMap<String, BTreeSet<String>> {
    let root = &config.repo_root;
    let mut links = BTreeMap::<_, BTreeSet<_>>::new();
    let mut add = |path: &str, below: &dyn Fn() -> Vec<String>| {
        let passed = linked_paths(tree, root, path);
        if passed.is_empty() {
            return;
        }
        let below = below();
        for path in passed {
            let files: Vec<_> = below.iter().map(|file| format!("{path}/{file}")).collect();
            let files = if files.is_empty() {
                vec![path.clone()]
            } else {
                files
            };
            links.entry(path).or_default().extend(files);
        }
    };
    for (index, source) in config.roots.iter().enumerate() {
        add(&relative(&source.directory, root), &|| {
            let files = head.catalogue().inventory.files.iter();
            files
                .filter(|file| file.root_index == index)
                .filter_map(|file| file.absolute.strip_prefix(&source.directory).ok())
                .map(|file| relative(file, root))
                .collect()
        });
    }
    for (index, part) in config.parts().iter().enumerate() {
        if part.storybook.is_some() {
            let folder = config.storybook_folder(index);
            add(&folder, &|| child_files(tree, &root.join(&folder)));
        }
    }
    links
}

/// A path that Git can classify: inside the repository, and not installed.
pub(crate) fn repository_path(path: &str) -> Option<RepoPath> {
    if Path::new(path).is_absolute() || path.split('/').any(|part| part == "node_modules") {
        return None;
    }
    RepoPath::parse(path).ok()
}

fn child_files(tree: &dyn SourceTree, folder: &Path) -> Vec<String> {
    let children = tree
        .directory(folder)
        .ok()
        .flatten()
        .and_then(|folder| tree.children(&folder).ok());
    children
        .into_iter()
        .flatten()
        .filter(|child| matches!(child.kind, FileKind::File | FileKind::Symlink))
        .map(|child| child.name)
        .collect()
}

/// The path and each path to which its links lead, until one has no link or is installed.
fn linked_paths(tree: &dyn SourceTree, root: &Path, path: &str) -> Vec<String> {
    let mut passed = Vec::new();
    let mut path = path.to_owned();
    while passed.len() < LINK_LIMIT
        && repository_path(&path).is_some()
        && let Some(next) = followed(tree, root, &path)
    {
        passed.push(path);
        path = next;
    }
    passed
}

/// The path to which the first link on `path` leads, or none without a link.
fn followed(tree: &dyn SourceTree, root: &Path, path: &str) -> Option<String> {
    let mut folder = root.to_owned();
    let mut parts = path.split('/');
    while let Some(part) = parts.next() {
        let entry = folder.join(part);
        if let Some(target) = tree.link(&entry).ok().flatten() {
            let mut reached = normalize(&folder.join(target));
            // A link can write the repository root in another form.
            if !reached.starts_with(root)
                && let (Some(parent), Some(name)) = (reached.parent(), reached.file_name())
                && let Ok(Some(parent)) = tree.project(parent)
            {
                reached = parent.identity.join(name);
            }
            reached.extend(parts);
            return Some(relative(&reached, root));
        }
        folder = entry;
    }
    None
}

#[cfg(test)]
#[path = "_tests_/configured_paths_tests.rs"]
mod configured_paths_tests;
