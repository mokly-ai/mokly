//! Two stylesheets look for an import in one directory that changes while they compile.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_css::types::{Bundle, StylesheetBundler, StylesheetRoot};
use mokly_graph::source_snapshot::SourceSnapshot;
use mokly_source_interface::tree::{Child, FileKind, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::stylesheet_cache::CachedStylesheets;
use crate::stylesheet_compiler::CompileRoot;
use crate::stylesheet_store::StylesheetCache;

use super::stylesheet_support::{self, compiled, root};

const SHARED: &str = "/repo/shared";

type Names = Arc<Mutex<BTreeSet<String>>>;

fn names(names: &[&str]) -> BTreeSet<String> {
    names.iter().map(|name| (*name).into()).collect()
}

/// The directory as it is now.
fn disk(files: &Names) -> Arc<dyn SourceTree> {
    let files = files.clone();
    Arc::new(
        Unimock::new(SourceTreeMock::children.stub(|each| {
            each.call(matching!((path) if *path == Path::new(SHARED)))
                .answers_arc(Arc::new(move |_, _| {
                    let child = |name: &String| Child {
                        name: name.clone(),
                        kind: FileKind::File,
                    };
                    Ok(files.lock().unwrap().iter().map(child).collect())
                }));
        }))
        .no_verify_in_drop(),
    )
}

fn bundle(root: &StylesheetRoot) -> Bundle {
    Bundle {
        read_evidence: Default::default(),
        inputs: Default::default(),
        ..stylesheet_support::bundle(root)
    }
}

/// One build of `one.css` and `two.css`, as `build_roots` describes it.
fn build(
    shared: &Arc<Mutex<StylesheetCache>>,
    files: &Names,
    writes: [&'static [&'static str]; 2],
) -> (Vec<String>, BTreeMap<String, BTreeSet<String>>) {
    build_roots(shared, files, ["one.css", "two.css"], writes)
}

/// One build of `roots`. Each compile lists the directory first. Then the files that `writes`
/// gives for its root replace the files in the directory. The result holds the roots that
/// compiled and the names that the watcher gets.
fn build_roots<const N: usize>(
    shared: &Arc<Mutex<StylesheetCache>>,
    files: &Names,
    roots: [&'static str; N],
    writes: [&'static [&'static str]; N],
) -> (Vec<String>, BTreeMap<String, BTreeSet<String>>) {
    let compiles = Arc::new(Mutex::new(Vec::new()));
    let (started, written) = (compiles.clone(), files.clone());
    let compiler = Unimock::new(CompileRoot.stub(|each| {
        each.call(matching!(_))
            .answers_arc(Arc::new(move |_, root| {
                started.lock().unwrap().push(root.path.clone());
                let mut files = written.lock().unwrap();
                let mut compilation = compiled(bundle(root));
                compilation
                    .capture
                    .stamp
                    .memberships
                    .insert(SHARED.into(), Some(files.iter().map(Into::into).collect()));
                *files = names(writes[roots.iter().position(|path| *path == root.path).unwrap()]);
                Ok(compilation)
            }));
    }))
    .no_verify_in_drop();
    let attempt = CachedStylesheets::new(
        Arc::new(compiler),
        Arc::new(SourceSnapshot::new(disk(files))),
        "/repo".into(),
        "settings".into(),
        shared.clone(),
    )
    .with_current_tree(Some(disk(files)));
    for path in roots {
        attempt.bundle(&root(path)).unwrap();
    }
    let watched = attempt.settle().unwrap();
    let compiles = compiles.lock().unwrap().clone();
    (compiles, watched)
}

fn start(files: &[&str]) -> (Arc<Mutex<StylesheetCache>>, Names) {
    (Arc::default(), Arc::new(Mutex::new(names(files))))
}

fn watched(files: &[&str]) -> BTreeMap<String, BTreeSet<String>> {
    BTreeMap::from([("shared".into(), names(files))])
}

#[test]
fn a_directory_that_each_compile_changes_rebuilds_one_time() {
    let (shared, files) = start(&["value.css"]);
    let first = build(&shared, &files, [&["out-1"], &["out-2"]]);
    assert_eq!(first.0, ["one.css", "two.css"]);
    assert_eq!(first.1, watched(&["value.css"]));
    let second = build(&shared, &files, [&["out-3"], &["out-4"]]);
    assert_eq!(second.0, ["one.css", "two.css"]);
    assert_eq!(second.1, watched(&["out-4"]));
    let third = build(&shared, &files, [&[], &[]]);
    assert_eq!(third, (Vec::new(), BTreeMap::new()));
}

#[test]
fn a_file_that_lands_after_the_first_lookup_compiles_the_first_stylesheet_again() {
    let (shared, files) = start(&["value.css"]);
    let landed: &[&str] = &["value", "value.css"];
    let first = build(&shared, &files, [landed, landed]);
    assert_eq!(first.1, watched(&["value.css"]));
    let second = build(&shared, &files, [landed, landed]);
    assert_eq!(second, (vec!["one.css".into()], BTreeMap::new()));
    let later: &[&str] = &["later", "value", "value.css"];
    *files.lock().unwrap() = names(&["value.css"]);
    let third = build(&shared, &files, [later, later]);
    assert_eq!(third.1, watched(&["value.css"]));
}

#[test]
fn a_file_that_only_the_later_stylesheet_saw_compiles_it_again() {
    let (shared, files) = start(&["value.css"]);
    let first = build(&shared, &files, [&["draft", "value.css"], &["value.css"]]);
    assert_eq!(first.1, watched(&["draft", "value.css"]));
    let second = build(&shared, &files, [&[], &["value.css"]]);
    assert_eq!(second, (vec!["two.css".into()], BTreeMap::new()));
}

#[test]
fn a_new_stylesheet_gets_its_rebuild_in_a_directory_that_kept_changing() {
    for roots in [["three.css", "four.css"], ["three.css", "two.css"]] {
        let (shared, files) = start(&["value.css"]);
        build(&shared, &files, [&["out-1"], &["out-2"]]);
        let settled = build(&shared, &files, [&["out-3"], &["out-4"]]);
        assert_eq!(settled.1, watched(&["out-4"]));
        let last: &[&str] = &["more", "value"];
        let first = build_roots(&shared, &files, roots, [&["value"], last]);
        assert_ne!(first.1, watched(last));
        let second = build_roots(&shared, &files, roots, [last, last]);
        assert!(second.0.contains(&"three.css".into()));
        assert_eq!(second.1, BTreeMap::new());
    }
}

#[test]
fn a_stylesheet_that_left_and_came_back_gets_its_rebuild() {
    let (shared, files) = start(&["value.css"]);
    build(&shared, &files, [&["out-1"], &["out-2"]]);
    build(&shared, &files, [&["out-3"], &["out-4"]]);
    let roots = ["three.css", "four.css"];
    let other = build_roots(&shared, &files, roots, [&["out-5"], &["later"]]);
    assert_eq!(other.1, watched(&["out-5"]));
    let back = build(&shared, &files, [&["value"], &["value"]]);
    assert_eq!(back.1, watched(&["later"]));
}

#[test]
fn a_build_without_a_change_gives_each_stylesheet_its_rebuild_again() {
    let (shared, files) = start(&["value.css"]);
    build(&shared, &files, [&["out-1"], &["out-2"]]);
    build(&shared, &files, [&["out-3"], &["out-4"]]);
    let roots = ["one.css", "two.css", "new.css"];
    let quiet = build_roots(&shared, &files, roots, [&[], &[], &["out-4"]]);
    assert_eq!(quiet, (vec!["new.css".into()], BTreeMap::new()));
    *files.lock().unwrap() = names(&["value.css"]);
    let first = build(&shared, &files, [&["value"], &["value"]]);
    assert_eq!(first.1, watched(&["value.css"]));
}
