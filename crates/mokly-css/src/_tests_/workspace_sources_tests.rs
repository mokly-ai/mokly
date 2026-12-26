//! Run the same workspace layout cases as the JavaScript resolver.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use serde::Deserialize;
use unimock::{MockFn, Unimock, matching};

use crate::resolution::{Resolution, SourcePackages};
use crate::workspace_sources::{source, workspace_package_name};

#[derive(Deserialize)]
struct Fixture {
    files: BTreeMap<PathBuf, String>,
    links: BTreeMap<PathBuf, PathBuf>,
    cases: Vec<Case>,
}

#[derive(Deserialize)]
struct Case {
    #[serde(default, rename = "configurationDirectory")]
    configuration_directory: String,
    name: String,
    target: PathBuf,
    expected: Option<PathBuf>,
    #[serde(default)]
    extensions: Vec<String>,
    #[serde(
        default,
        rename = "sourcePackages",
        deserialize_with = "source_packages"
    )]
    source_packages: Vec<SourcePackages>,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum Entry {
    Folders(BTreeMap<String, String>),
    Disabled(bool),
}

fn source_packages<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> Result<Vec<SourcePackages>, D::Error> {
    Vec::<BTreeMap<String, Entry>>::deserialize(deserializer)?
        .into_iter()
        .map(|entries| {
            entries
                .into_iter()
                .map(|(name, entry)| match entry {
                    Entry::Folders(folders) => Ok((name, Some(folders))),
                    Entry::Disabled(false) => Ok((name, None)),
                    Entry::Disabled(true) => Err(serde::de::Error::custom("expected false")),
                })
                .collect()
        })
        .collect()
}

fn root() -> &'static Path {
    Path::new(if cfg!(windows) { "C:/repo" } else { "/repo" })
}

fn tree(files: BTreeMap<PathBuf, String>, links: BTreeMap<PathBuf, PathBuf>) -> Unimock {
    let real = Arc::new(move |path: &Path| {
        let relative = path.strip_prefix(root()).unwrap();
        links
            .iter()
            .find_map(|(link, target)| Some(target.join(relative.strip_prefix(link).ok()?)))
            .unwrap_or_else(|| relative.into())
    });
    let files = Arc::new(files);
    let (projected, projection) = (real.clone(), files.clone());
    let node = Arc::new(move |path: &Path| {
        let file = projected(path);
        let kind = if projection.contains_key(&file) {
            FileKind::File
        } else if projection.keys().any(|known| known.starts_with(&file)) {
            FileKind::Directory
        } else {
            return None;
        };
        Some(Node {
            identity: root().join(file),
            lexical_kind: kind,
            kind,
        })
    });
    let physical = node.clone();
    Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| Ok(node(path)))),
        SourceTreeMock::physical
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                Ok(physical(path).map(|node| node.identity))
            })),
        SourceTreeMock::read
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                Ok(files[&real(path)].as_bytes().to_vec())
            })),
    ))
    .no_verify_in_drop()
}

#[test]
fn workspace_package_targets_follow_the_shared_source_lookup_cases() {
    let root = root();
    let fixture: Fixture = serde_json::from_str(include_str!(
        "../../../../tests/fixtures/workspace-sources.json"
    ))
    .unwrap();
    let files = fixture
        .files
        .into_iter()
        .map(|(file, text)| (file, text.replace("{root}", root.to_str().unwrap())))
        .collect();
    let tree = tree(files, fixture.links);
    for case in fixture.cases {
        let settings = Resolution {
            config_directory: case.configuration_directory,
            extensions: case.extensions,
            source_packages: case.source_packages,
            ..Default::default()
        };
        assert_eq!(
            source(&tree, root, &root.join(case.target), &settings),
            case.expected.map(|path| root.join(path)),
            "{}",
            case.name
        );
    }
}

#[test]
fn a_package_name_reads_as_esbuild_reads_it() {
    for (manifest, expected) in [
        ("\u{feff}{\"name\":\"ui\"}", Some("ui")),
        (r#"{"name":"ui","name":"other"}"#, Some("ui")),
        (r#"{"name":"","name":"ui"}"#, None),
        (r#"{"name":1,"name":"ui"}"#, None),
        (r#"{"private":true}"#, None),
        (r#"{"name":"ui","unused":[1e999,"\ud800"]}"#, Some("ui")),
        (r#"["ui"]"#, None),
    ] {
        let files = BTreeMap::from([("packages/ui/package.json".into(), manifest.into())]);
        let target = root().join("packages/ui/dist/skin.css");
        assert_eq!(
            workspace_package_name(&tree(files, BTreeMap::new()), root(), &target).as_deref(),
            expected,
            "{manifest}"
        );
    }
}

/// Find the source of a package whose `tsconfig.json` extends one value.
fn shared_layout(
    extends: &str,
    files: &[(&str, &str)],
    links: &[(&str, &str)],
    settings: &Resolution,
) -> Option<PathBuf> {
    let extends = format!(r#"{{"extends":"{extends}"}}"#);
    let package = [
        ("packages/ui/package.json", r#"{"name":"ui"}"#),
        ("packages/ui/tsconfig.json", extends.as_str()),
        ("packages/ui/authored/skin.css", ""),
    ];
    let files = package
        .iter()
        .chain(files)
        .map(|(file, text)| (file.into(), (*text).into()))
        .collect();
    let links = links
        .iter()
        .map(|(link, target)| (link.into(), target.into()))
        .collect();
    let target = root().join("packages/ui/compiled/skin.css");
    source(&tree(files, links), root(), &target, settings)
}

const LAYOUT: &str =
    r#"{"compilerOptions":{"outDir":"${configDir}/compiled","rootDir":"${configDir}/authored"}}"#;

#[test]
fn an_absolute_layout_path_of_the_working_tree_reads_the_file_of_this_side() {
    let working = if cfg!(windows) { "C:/work" } else { "/work" };
    let extends = format!("{working}/configs/layout.json");
    let layout = |settings| {
        let files = [("configs/layout.json", LAYOUT)];
        shared_layout(&extends, &files, &[], &settings)
    };
    assert_eq!(layout(Resolution::default()), None);
    let settings = Resolution {
        repository_roots: vec![working.into()],
        ..Default::default()
    };
    let expected = root().join("packages/ui/authored/skin.css");
    assert_eq!(layout(settings), Some(expected));
}

#[test]
fn a_layout_file_in_a_root_outside_the_repository_finds_the_packages_beside_it() {
    let settings = Resolution {
        dependency_roots: vec!["node_modules".into(), "node_modules/.mokly-roots/1".into()],
        ..Default::default()
    };
    let source = shared_layout(
        "first/tsconfig.json",
        &[
            (
                "node_modules/.mokly-roots/1/first/tsconfig.json",
                r#"{"extends":"second/tsconfig.json"}"#,
            ),
            ("node_modules/.mokly-roots/1/second/tsconfig.json", LAYOUT),
        ],
        &[("node_modules/first", "node_modules/.mokly-roots/1/first")],
        &settings,
    );
    let expected = root().join("packages/ui/authored/skin.css");
    assert_eq!(source, Some(expected));
}

#[test]
fn relative_folders_of_an_installed_layout_start_from_its_authored_folder() {
    let settings = Resolution {
        dependency_aliases: BTreeMap::from([(
            "packages/ui/node_modules".into(),
            "node_modules/.mokly-roots/1".into(),
        )]),
        ..Default::default()
    };
    let layout = r#"{"compilerOptions":{"outDir":"../../compiled","rootDir":"../../authored"}}"#;
    let files = [("node_modules/.mokly-roots/1/first/tsconfig.json", layout)];
    let expected = root().join("packages/ui/authored/skin.css");
    assert_eq!(
        shared_layout("first/tsconfig.json", &files, &[], &settings),
        Some(expected)
    );
}
