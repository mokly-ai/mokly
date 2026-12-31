//! Find the modules, and the paths through links, that the configuration names.

use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::ffi::OsString;
use std::path::Path;

use mokly_catalogue::config::relative;
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::discovery::SourceKind;
use mokly_git::identity::RepoPath;
use mokly_graph::comparison_input::ModuleImports;
use mokly_graph::types::RenderGeneration;
use mokly_source_interface::tree::{Child, FileKind, LINK_LIMIT, SourceTree};

/// The renderers and PostCSS modules that the head loaded, under their configured
/// paths and their link targets. The head compiles every configured renderer, and
/// a folder graph leaves out the modules of a renderer that does not compile.
pub(super) fn configured_modules(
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

/// Each path by which a root, a named Storybook folder, or the `main.*` file of a root is reached
/// through a link, with the files that Mokly reads below it. Git for Windows reads a junction as
/// a folder, so only the files tell whether it ignores one.
pub(super) fn configured_links(
    config: &ResolvedConfig,
    head: &dyn RenderGeneration,
    tree: &dyn SourceTree,
) -> BTreeMap<String, BTreeSet<String>> {
    let root = &config.repo_root;
    let mut links = BTreeMap::new();
    let add =
        |links: &mut BTreeMap<_, BTreeSet<_>>, path: &str, below: &dyn Fn() -> Vec<String>| {
            let passed = linked_paths(tree, root, path);
            if passed.is_empty() {
                return;
            }
            let below = below();
            for Passed { path, whole } in passed {
                let files: Vec<_> = if whole && !below.is_empty() {
                    below.iter().map(|file| format!("{path}/{file}")).collect()
                } else {
                    vec![path.clone()]
                };
                links.entry(path).or_default().extend(files);
            }
        };
    for (index, source) in config.roots.iter().enumerate() {
        add(&mut links, &relative(&source.directory, root), &|| {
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
            add(&mut links, &folder, &|| {
                files_below(tree, &root.join(&folder))
            });
        }
    }
    let has_stories = |index| {
        let mut files = head.catalogue().inventory.files.iter();
        files.any(|file| file.root_index == index && file.kind == SourceKind::Stories)
    };
    let mains = config.roots.iter().enumerate().filter_map(|(index, root)| {
        // A main file that only names stories has no effect without one.
        root.storybook_main()
            .filter(|_| root.from_storybook_main() || has_stories(index))
    });
    for main in mains.collect::<BTreeSet<_>>() {
        // The warning of the folder already names the link.
        if !links.keys().any(|path| Path::new(main).starts_with(path)) {
            add(&mut links, main, &|| files_below(tree, &root.join(main)));
            let twins = unlinked_twins(tree, root, main);
            links
                .entry(main.to_owned())
                .and_modify(|files| files.extend(twins));
        }
    }
    links
}

/// The other names by which the folder of a `main.*` file selects the same file without a link. A
/// base that has one of them needs no link.
fn unlinked_twins(tree: &dyn SourceTree, root: &Path, main: &str) -> Vec<String> {
    let target = |path: &Path| Some(tree.project(path).ok()??.identity);
    let main = root.join(main);
    let (Some(folder), Some(selected)) = (main.parent(), target(&main)) else {
        return Vec::new();
    };
    children(tree, folder)
        .into_iter()
        .map(|child| folder.join(child.name))
        .filter(|path| *path != main && path.file_stem() == main.file_stem())
        .filter(|path| target(path).as_ref() == Some(&selected))
        .map(|path| relative(&path, root))
        .filter(|path| linked_paths(tree, root, path).is_empty())
        .collect()
}

/// A path that Git can classify: inside the repository, and not installed.
pub(super) fn repository_path(path: &str) -> Option<RepoPath> {
    if Path::new(path).is_absolute() || path.split('/').any(|part| part == "node_modules") {
        return None;
    }
    RepoPath::parse(path).ok()
}

/// The files directly in a folder, or else those of its first folder that holds one. Installed
/// files tell nothing about the folder.
fn files_below(tree: &dyn SourceTree, folder: &Path) -> Vec<String> {
    let (folders, files): (Vec<_>, Vec<_>) = children(tree, folder)
        .into_iter()
        .filter(|child| child.name != "node_modules")
        .partition(|child| child.kind == FileKind::Directory);
    if !files.is_empty() {
        return files.into_iter().map(|child| child.name).collect();
    }
    folders
        .iter()
        .map(|child| (child, files_below(tree, &folder.join(&child.name))))
        .find(|(_, files)| !files.is_empty())
        .map(|(child, files)| {
            let named = files.iter().map(|file| format!("{}/{file}", child.name));
            named.collect()
        })
        .unwrap_or_default()
}

fn children(tree: &dyn SourceTree, folder: &Path) -> Vec<Child> {
    let folder = tree.directory(folder).ok().flatten();
    folder
        .and_then(|folder| tree.children(&folder).ok())
        .unwrap_or_default()
}

/// One path through a link. A path that a `..` follows is not `whole`: it ends at that `..`.
struct Passed {
    path: String,
    whole: bool,
}

/// The path and each path to which its links lead, until one has no link or is installed. A `..`
/// after a link leaves the folder to which the link leads, as the filesystem reads it.
fn linked_paths(tree: &dyn SourceTree, root: &Path, path: &str) -> Vec<Passed> {
    let mut passed = Vec::new();
    let mut folder = root.to_owned();
    let mut rest: VecDeque<OsString> = path.split('/').map(OsString::from).collect();
    let mut links = 0;
    while let Some(part) = rest.pop_front() {
        match part.to_str() {
            Some("" | ".") => continue,
            Some("..") => {
                folder.pop();
                continue;
            }
            _ => {}
        }
        let entry = folder.join(&part);
        let Some(target) = tree.link(&entry).ok().flatten() else {
            folder = entry;
            continue;
        };
        links += 1;
        if links > LINK_LIMIT {
            break;
        }
        if entry.starts_with(root) {
            let mut through = entry;
            through.extend(rest.iter().take_while(|part| *part != ".."));
            let path = relative(&through, root);
            if repository_path(&path).is_none() {
                break;
            }
            let whole = !rest.iter().any(|part| part == "..");
            passed.push(Passed { path, whole });
        }
        let mut reached = folder.join(target);
        // A link can write the repository root in another form.
        if !reached.starts_with(root)
            && let (Some(parent), Some(name)) = (reached.parent(), reached.file_name())
            && let Ok(Some(parent)) = tree.project(parent)
        {
            reached = parent.identity.join(name);
        }
        let Ok(below) = reached.strip_prefix(root) else {
            break;
        };
        for part in below.iter().rev() {
            rest.push_front(part.to_owned());
        }
        folder = root.to_owned();
    }
    passed
}

#[cfg(test)]
#[path = "../_tests_/configured_paths_tests.rs"]
mod configured_paths_tests;
