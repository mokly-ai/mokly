//! Git for Windows reads a junction as a folder. So the files below a configured link tell
//! whether Git ignores the link.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_catalogue::config_types::{
    Config, ResolvedConfig, ResolvedRoot, RootConfig, StorybookConfig,
};
use mokly_catalogue::discovery::{Inventory, SourceFile, SourceKind};
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_catalogue::storybook_roots::{
    StorybookEntry, StorybookReaderMock, StorybookStories, expand,
};
use mokly_css::dependencies::ImportKind;
use mokly_git::repository::{ClassifiedPath, RepositoryMock, WorkingPathStatus};
use mokly_graph::comparison_input::ModuleImports;
use mokly_graph::types::RenderGenerationMock;
use mokly_model::catalogue::CatalogueModel;
use mokly_source_interface::tree::{Child, FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::configured_links;
use crate::ignored_modules::warnings;

#[test]
fn a_configured_link_gets_a_warning_only_when_git_ignores_each_file_below_it() {
    let texts = |ignored: &'static [&'static str]| {
        let tree: &'static dyn SourceTree = Box::leak(Box::new(Unimock::new(
            SourceTreeMock::link
                .each_call(matching!(_))
                .answers(&|_, path| {
                    Ok((path == Path::new("/repo/linked")).then(|| PathBuf::from("shared")))
                }),
        )));
        let inputs: &'static BTreeMap<String, ImportKind> = Box::leak(Box::default());
        let links: &'static BTreeSet<String> = Box::leak(Box::default());
        let head = Unimock::new((
            RenderGenerationMock::module_imports
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| {
                    Some(ModuleImports {
                        javascript: None,
                        stylesheet_inputs: inputs,
                        stylesheet_links: links,
                        tree,
                    })
                })),
            RenderGenerationMock::catalogue
                .each_call(matching!())
                .returns(catalogue(&["one", "two"])),
        ));
        let repository = Unimock::new(
            RepositoryMock::working_path_statuses
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, paths| {
                    let status = |path: &str| {
                        if ignored.contains(&path) {
                            WorkingPathStatus::Ignored
                        } else {
                            WorkingPathStatus::Untracked
                        }
                    };
                    Ok(paths
                        .iter()
                        .map(|path| ClassifiedPath {
                            name: path.clone(),
                            status: status(path.as_str()),
                        })
                        .collect())
                })),
        );
        warnings(&repository, &config(), &head)
            .unwrap()
            .iter()
            .map(|warning| warning.message.joined())
            .collect::<Vec<_>>()
    };

    assert_eq!(
        texts(&["linked/one.screen.html", "linked/two.screen.html"]),
        ["module linked is ignored by Git, so a later base cannot load it"]
    );
    assert_eq!(texts(&["linked/one.screen.html"]), [""; 0]);
}

#[test]
fn a_parent_step_after_a_link_leaves_the_folder_to_which_the_link_leads() {
    let tree = tree(
        &[
            ("/repo/linked", "parts/hop/../end"),
            ("/repo/parts/hop", "../other/deep"),
            ("/repo/parts/end", "unused"),
            ("/repo/other/end", "real"),
        ],
        &[],
    );
    assert_eq!(
        checked(&config(), &tree),
        [
            "linked: linked/one.screen.html",
            "other/end: other/end/one.screen.html",
            "parts/hop: parts/hop",
        ]
    );
}

#[test]
fn a_main_file_that_discovery_reads_counts_with_each_name_of_the_same_file() {
    let main = "/repo/.storybook/main.js";
    let linked = tree(&[(main, "../shared/main.js")], &["/repo/shared/main.js"]);
    assert_eq!(
        checked(&main_config(&linked, ""), &linked),
        [".storybook/main.js: .storybook/main.js"]
    );

    let twin = tree(
        &[(main, "main.ts")],
        &["/repo/.storybook/main.js", "/repo/.storybook/main.ts"],
    );
    assert_eq!(
        checked(&main_config(&twin, ""), &twin),
        [".storybook/main.js: .storybook/main.js, .storybook/main.ts"]
    );

    // This root needs the file only for the names of its stories, and it has none.
    assert_eq!(checked(&main_config(&linked, "specs"), &linked), [""; 0]);
}

#[test]
fn a_file_in_a_nested_folder_tells_whether_git_ignores_a_storybook_folder() {
    let mut config = config();
    config.input.storybook = Some(StorybookConfig::Folder("setup".into()));
    config.roots.clear();
    let tree = tree(
        &[("/repo/setup", "shared/setup")],
        &[
            "/repo/shared/setup/node_modules/kit/index.js",
            "/repo/shared/setup/main.js/index.js",
        ],
    );
    assert_eq!(checked(&config, &tree), ["setup: setup/main.js/index.js"]);
}

/// One root whose discovery read a `main.*` file. The root without `dir` takes its entries.
fn main_config(tree: &dyn SourceTree, dir: &str) -> ResolvedConfig {
    let mut config = config();
    config.roots[0].input.dir = dir.into();
    config.input.storybook = Some(StorybookConfig::Options {
        config: ".storybook".into(),
        url: Some("https://storybook.example.com".into()),
    });
    let stories = StorybookStories {
        main: ".storybook/main.js".into(),
        entries: vec![StorybookEntry {
            directory: "specs".into(),
            files: "*.stories.tsx".into(),
            ..Default::default()
        }],
        inputs: Default::default(),
        dependency_directories: Vec::new(),
    };
    let read = StorybookReaderMock::read.some_call(matching!(_));
    expand(&mut config, tree, &Unimock::new(read.returns(Ok(stories)))).unwrap();
    config
}

/// Each configured link of a catalogue with one page, with the files below it.
fn checked(config: &ResolvedConfig, tree: &dyn SourceTree) -> Vec<String> {
    let head = Unimock::new(
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(catalogue(&["one"])),
    )
    .no_verify_in_drop();
    configured_links(config, &head, tree)
        .iter()
        .map(|(path, files)| {
            let files: Vec<_> = files.iter().map(String::as_str).collect();
            format!("{path}: {}", files.join(", "))
        })
        .collect()
}

/// A tree with links and files.
fn tree(links: &[(&str, &str)], files: &[&str]) -> Unimock {
    let links: BTreeMap<PathBuf, PathBuf> = links
        .iter()
        .map(|(link, target)| (link.into(), target.into()))
        .collect();
    let targets = links.clone();
    let real = Arc::new(move |path: &Path| {
        let linked = targets.iter().find_map(|(link, target)| {
            let below = path.strip_prefix(link).ok()?;
            Some(
                link.with_file_name(target)
                    .components()
                    .chain(below.components())
                    .collect(),
            )
        });
        linked.unwrap_or_else(|| path.to_owned())
    });
    let directory = real.clone();
    let files: Vec<PathBuf> = files.iter().map(Into::into).collect();
    Unimock::new((
        SourceTreeMock::link
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| Ok(links.get(path).cloned()))),
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                Ok(Some(Node {
                    identity: real(path),
                    lexical_kind: FileKind::Directory,
                    kind: FileKind::Directory,
                }))
            })),
        SourceTreeMock::directory
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| Ok(Some(directory(path))))),
        SourceTreeMock::children
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                let below = files.iter().filter_map(|file| file.strip_prefix(path).ok());
                Ok(below
                    .filter_map(|below| {
                        let mut parts = below.iter();
                        let name = parts.next()?.to_str()?.to_owned();
                        let kind = match parts.next() {
                            Some(_) => FileKind::Directory,
                            None => FileKind::File,
                        };
                        Some(Child { name, kind })
                    })
                    .collect())
            })),
    ))
    .no_verify_in_drop()
}

fn config() -> ResolvedConfig {
    let directory = PathBuf::from("/repo/linked");
    ResolvedConfig {
        input: Config::default(),
        repo_root: "/repo".into(),
        file: "/repo/mokly.config.json".into(),
        roots: vec![ResolvedRoot {
            input: serde_json::from_str::<RootConfig>(r#"{"dir":"linked"}"#).unwrap(),
            identity: "/repo/shared".into(),
            directory,
            storybook: Default::default(),
        }],
        modules: Default::default(),
        authored_inputs: Vec::new(),
    }
}

fn catalogue(names: &[&str]) -> PreparedCatalogue {
    let files = names.iter().map(|name| SourceFile {
        path: format!("linked/{name}.screen.html"),
        absolute: format!("/repo/linked/{name}.screen.html").into(),
        identity: format!("shared/{name}.screen.html"),
        root_index: 0,
        kind: SourceKind::Screen,
        excluded: false,
    });
    let mut inventory = Inventory::default();
    inventory.files.extend(files);
    PreparedCatalogue {
        model: CatalogueModel {
            entries: Vec::new(),
            folders: Vec::new(),
            sources: Vec::new(),
            color_schemes: Vec::new(),
        },
        inventory,
        templates: Default::default(),
        documents: Default::default(),
        slot_fragments: Default::default(),
        elements: Default::default(),
        prop_validators: Default::default(),
        javascript: Default::default(),
        dependency_directories: Default::default(),
        warnings: Vec::new(),
    }
}
