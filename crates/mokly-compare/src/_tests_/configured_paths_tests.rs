//! Git for Windows reads a junction as a folder. So the files below a configured link tell
//! whether Git ignores the link.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_catalogue::config_types::{Config, ResolvedConfig, ResolvedRoot, RootConfig};
use mokly_catalogue::discovery::{Inventory, SourceFile, SourceKind};
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_css::dependencies::ImportKind;
use mokly_git::repository::{ClassifiedPath, RepositoryMock, WorkingPathStatus};
use mokly_graph::comparison_input::ModuleImports;
use mokly_graph::types::RenderGenerationMock;
use mokly_model::catalogue::CatalogueModel;
use mokly_source_interface::tree::{SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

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
        let head = Unimock::new((
            RenderGenerationMock::module_imports
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| {
                    Some(ModuleImports {
                        javascript: None,
                        stylesheet_inputs: inputs,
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
