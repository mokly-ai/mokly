//! A Storybook folder appears between two transforms of one stylesheet root.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::{Arc, Mutex, Once};

use mokly_catalogue::config_types::{Config, ResolvedConfig, ResolvedModules};
use mokly_css::compile_lookups::CompileLookups;
use mokly_css::error::CssError;
use mokly_css::resolution::Resolution;
use mokly_css::types::StylesheetRoot;
use mokly_model::material::digest;
use mokly_sidecar::error::{Error, RemoteCode, RequestCode};
use mokly_sidecar::failed_lookups::FailedLookups;
use mokly_sidecar::methods::Call;
use mokly_sidecar::pool::PoolMock;
use mokly_sidecar::results::ViteCss;
use mokly_sidecar::wire::MethodResult;
use mokly_source_interface::read_states::{FileStatesMock, ReadStates};
use mokly_source_interface::tree::{FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::runtime::Runtime;
use crate::side::SideInputs;
use crate::stylesheet_compiler::{CapturingCompiler, RootCompiler};
use crate::vite_stylesheets::ViteStylesheets;

use super::ViteRootCompiler;

const SOURCE: &[u8] = b".theme { color: fixture-color }";

/// The Storybook folder that the sidecar finds in one transform.
#[derive(Clone, Copy)]
enum Folder {
    Absent,
    Navy,
    /// A setup whose CSS names a missing asset.
    Rejected,
    /// A setup that cannot compile the stylesheet.
    Failed,
}

use Folder::{Absent, Failed, Navy, Rejected};

impl Folder {
    fn css(self) -> Result<ViteCss, Error> {
        let (color, target) = match self {
            Failed => {
                return Err(Error::Remote {
                    code: RemoteCode::Request(RequestCode::BundleFailed),
                    message: "broken".into(),
                    lookups: Some(FailedLookups::from([("theme/gone.css".into(), None)])),
                    changed_layouts: Default::default(),
                    repository_loads: Default::default(),
                });
            }
            Absent => ("olive", None),
            Navy => ("navy", Some("store/navy".into())),
            Rejected => ("url(./missing.png)", Some("store/rejected".into())),
        };
        Ok(ViteCss {
            changed_layouts: BTreeMap::new(),
            text: format!(".theme {{ color: {color} }}\n"),
            class_map: BTreeMap::new(),
            named_exports: BTreeMap::new(),
            source_digest: digest(SOURCE),
            dependencies: BTreeMap::new(),
            imported_by: BTreeMap::new(),
            import_links: Vec::new(),
            metadata_inputs: BTreeMap::new(),
            late_inputs: Vec::new(),
            written_inputs: Vec::new(),
            metadata_directories: BTreeMap::new(),
            changed_directories: BTreeMap::new(),
            storybook_setups: BTreeMap::from([(".storybook".into(), target)]),
            storybook_links: BTreeMap::from([(
                ".storybook".into(),
                BTreeMap::from([("links/current".into(), Some("../store".into()))]),
            )]),
            env_inputs: None,
        })
    }
}

/// A tree whose stylesheets all have one source. `read` runs before each read of one.
fn tree(read: impl Fn(&Path) + Send + Sync + 'static) -> Arc<dyn SourceTree> {
    let tree = Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                let file = path.extension().is_some_and(|suffix| suffix == "css");
                Ok(file.then(|| Node {
                    identity: path.into(),
                    lexical_kind: FileKind::File,
                    kind: FileKind::File,
                }))
            }),
        SourceTreeMock::read
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                read(path);
                Ok(SOURCE.into())
            })),
        SourceTreeMock::digest
            .each_call(matching!(_))
            .answers(&|_, _| Ok(digest(SOURCE))),
    ));
    Arc::new(tree.no_verify_in_drop())
}

type Answers = Arc<Mutex<Vec<Folder>>>;

/// The transforms of a watched side. Each one finds the next folder of `answers`.
fn transforms(answers: &Answers) -> (Arc<ViteStylesheets>, SideInputs) {
    let answers = answers.clone();
    let pool = Unimock::new(
        PoolMock::request
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, call| {
                assert!(matches!(call, Call::TransformViteCss(_)));
                let css = answers.lock().unwrap().remove(0).css();
                css.map(MethodResult::ViteCss)
            })),
    );
    let runtime = Runtime::new(
        tree(|_| {}),
        tree(|_| {}),
        Arc::new(Unimock::new(())),
        Arc::new(pool.no_verify_in_drop()),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        "test".into(),
        None,
    )
    .with_stylesheet_watching();
    let config = ResolvedConfig {
        input: Config::default(),
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: ResolvedModules::default(),
        authored_inputs: vec![],
        roots: vec![],
    };
    let side = runtime.side(&config);
    let transform = ViteStylesheets::new(&runtime, &config, &side);
    (Arc::new(transform), side)
}

fn compiler(
    (transform, side): &(Arc<ViteStylesheets>, SideInputs),
    tree: Arc<dyn SourceTree>,
) -> ViteRootCompiler {
    ViteRootCompiler {
        transform: transform.clone(),
        base: CapturingCompiler {
            tree,
            root: "/repo".into(),
            resolution: Resolution::default(),
            postcss: None,
            watch_sources: None,
            read_states: None,
            side: side.clone(),
            deferred_sources: None,
        },
    }
}

fn root(stylesheets: [&str; 2]) -> StylesheetRoot {
    StylesheetRoot {
        path: "home.mockup.tsx".into(),
        stylesheets: stylesheets.map(Into::into).into(),
        excluded: Default::default(),
        vite_folder: None,
        local_css: false,
        postcss: None,
    }
}

/// The colors of a compiled root, and whether a later build can use it again.
fn compiled(compiler: &ViteRootCompiler, stylesheets: [&str; 2]) -> (Vec<String>, bool) {
    let compilation = compiler.compile(&root(stylesheets)).unwrap();
    let colors = compilation.bundle.css.lines();
    let colors = colors.filter_map(|line| line.trim().strip_prefix("color: "));
    (
        colors.map(Into::into).collect(),
        compilation.capture.consistent,
    )
}

fn colors(colors: [&str; 2]) -> Vec<String> {
    colors.map(String::from).into()
}

#[test]
fn a_root_that_mixes_two_storybook_folders_compiles_once_more() {
    for (case, folders, css, reusable) in [
        ("one folder", &[Navy, Navy][..], ["navy;", "navy;"], true),
        (
            "a new folder",
            &[Absent, Navy, Navy, Navy],
            ["navy;", "navy;"],
            true,
        ),
        (
            "a folder that changes again",
            &[Absent, Navy, Absent, Navy],
            ["olive;", "navy;"],
            false,
        ),
    ] {
        let answers = Arc::new(Mutex::new(folders.to_vec()));
        let compiler = compiler(&transforms(&answers), tree(|_| {}));
        let result = compiled(&compiler, ["one.css", "two.css"]);
        assert_eq!(result, (colors(css), reusable), "{case}");
        assert_eq!(
            answers.lock().unwrap().len(),
            0,
            "unused transforms: {case}"
        );
    }
}

/// Another root replaces the transform of a shared stylesheet after this root used it.
#[test]
fn a_root_checks_the_transforms_that_its_css_holds() {
    let answers = Arc::new(Mutex::new(vec![Absent, Navy, Navy, Navy, Navy, Navy, Navy]));
    let transforms = transforms(&answers);
    let other = compiler(&transforms, tree(|_| {}));
    let once = Once::new();
    let read = move |path: &Path| {
        if path.ends_with("first.css") {
            once.call_once(|| {
                let result = compiled(&other, ["shared.css", "second.css"]);
                assert_eq!(result, (colors(["navy;", "navy;"]), true));
            });
        }
    };
    let first = compiler(&transforms, tree(read));
    let result = compiled(&first, ["shared.css", "first.css"]);
    assert_eq!(result, (colors(["navy;", "navy;"]), true));
}

/// The repair files of a root that must fail, and the failure.
fn repairs(mut compiler: ViteRootCompiler) -> (CssError, Box<CompileLookups>) {
    compiler.base.watch_sources = Some(tree(|_| {}));
    let states = Unimock::new(FileStatesMock::state.stub(|each| {
        each.call(matching!(_)).answers(&|_, _| Ok(None));
    }))
    .no_verify_in_drop();
    compiler.base.read_states = Some(Arc::new(ReadStates::new(Arc::new(states))));
    let error = compiler
        .compile(&root(["one.css", "two.css"]))
        .err()
        .unwrap();
    let CssError::Repairable { source, lookups } = error else {
        panic!("a failed stylesheet must give its repair files: {error}");
    };
    (*source, lookups)
}

#[test]
fn a_rejected_root_gives_the_links_of_its_storybook_folder_to_the_repair_watch() {
    let answers = Arc::new(Mutex::new(vec![Rejected]));
    let (source, lookups) = repairs(compiler(&transforms(&answers), tree(|_| {})));
    assert!(matches!(source, CssError::Asset { .. }));
    for file in [".storybook", "links/current"] {
        assert!(lookups.inputs.files.contains(file), "{file}");
    }
}

#[test]
fn a_failed_transform_gives_its_files_and_those_of_the_finished_ones() {
    let answers = Arc::new(Mutex::new(vec![Navy, Failed]));
    let (source, lookups) = repairs(compiler(&transforms(&answers), tree(|_| {})));
    assert!(matches!(source, CssError::Runtime { .. }));
    for file in [".storybook", "theme/gone.css"] {
        assert!(lookups.inputs.files.contains(file), "{file}");
    }
}
