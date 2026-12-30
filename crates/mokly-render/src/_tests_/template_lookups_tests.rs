//! A repeated lookup finds each match of the tree, and the watch gets each folder that it reads.

use std::collections::BTreeMap;
use std::io::{self, ErrorKind};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_sidecar::compiled::TemplateImport;
use mokly_source_interface::error::SourceError;
use mokly_source_interface::tree::{Child, FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::TemplateLookup;

const KIT: &str = "/repo/kit";

/// The children of each folder of a tree. `linked.js` leads to a file, `folder.js` to a folder,
/// and no other link leads anywhere.
fn tree(folders: &[(&str, &[(&'static str, FileKind)])]) -> Unimock {
    let folders: BTreeMap<PathBuf, Vec<Child>> = folders
        .iter()
        .map(|(folder, children)| {
            let children = children.iter().map(|(name, kind)| Child {
                name: (*name).into(),
                kind: *kind,
            });
            (Path::new(KIT).join(folder), children.collect())
        })
        .collect();
    Unimock::new((
        SourceTreeMock::children
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, folder: &Path| {
                let folder: PathBuf = folder.components().collect();
                let error = |kind| SourceError::Io {
                    operation: "list directory",
                    path: folder.clone(),
                    source: io::Error::from(kind),
                };
                if folder.ends_with("locked") {
                    return Err(error(ErrorKind::PermissionDenied));
                }
                let children = folders.get(&folder).cloned();
                children.ok_or_else(|| error(ErrorKind::NotFound))
            })),
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                let name = path.file_name().unwrap().to_str().unwrap();
                let kind = match name {
                    "linked.js" => FileKind::File,
                    "folder.js" => FileKind::Directory,
                    _ => return Ok(None),
                };
                Ok(Some(Node {
                    identity: path.into(),
                    lexical_kind: FileKind::Symlink,
                    kind,
                }))
            }),
    ))
    .no_verify_in_drop()
}

fn lookup(nested: bool, files: &[&str]) -> TemplateLookup {
    let expression = if nested {
        r"^(?:[^/]*(?:/|$))*[^/]*\.js$"
    } else {
        r"^[^/]*\.js$"
    };
    let import = TemplateImport {
        directory: KIT.into(),
        name: "kit".into(),
        expression: expression.into(),
        nested,
        files: files.iter().map(|file| (*file).into()).collect(),
        links: Vec::new(),
    };
    TemplateLookup::new(&import, Path::new("/repo"))
}

const FILE: FileKind = FileKind::File;
const LINK: FileKind = FileKind::Symlink;
const FOLDER: FileKind = FileKind::Directory;

#[test]
fn a_repeated_lookup_differs_only_for_another_match() {
    let kit: &[_] = &[
        ("a.js", FILE),
        ("a.txt", FILE),
        ("linked.js", LINK),
        ("folder.js", LINK),
        ("gone.js", LINK),
        ("c", FOLDER),
        (".git", FOLDER),
        ("node_modules", FOLDER),
    ];
    let below: &[_] = &[("b.js", FILE)];
    let current = tree(&[
        ("", kit),
        ("c", below),
        (".git", below),
        ("node_modules", below),
    ]);
    let same = lookup(true, &["a.js", "c/b.js", "linked.js"]);
    assert!(same.repeated(&current) == Some(same.clone()));
    for files in [&["a.js", "linked.js"][..], &["a.js", "c/b.js"], &[]] {
        let old = lookup(true, files);
        assert!(old.repeated(&current) == Some(same.clone()), "{files:?}");
    }
    let flat = lookup(false, &["a.js", "linked.js"]);
    assert!(flat.repeated(&current) == Some(flat.clone()));
    assert!(same.repeated(&tree(&[])) == Some(lookup(true, &[])));
    let unreadable = tree(&[("", &[("a.js", FILE), ("locked", FOLDER)])]);
    assert!(same.repeated(&unreadable) == Some(lookup(true, &["a.js"])));
}

#[test]
fn the_watch_gets_each_folder_with_the_files_of_the_bundle() {
    let kit: &[_] = &[
        ("a.js", FILE),
        ("late.js", FILE),
        ("c", FOLDER),
        ("dist", FOLDER),
        ("locked", FOLDER),
        ("moved", FOLDER),
    ];
    let current = tree(&[("", kit), ("c", &[("d", FOLDER)]), ("c/d", &[])]);
    let gone = lookup(true, &["a.js"]);
    let gone = gone.folders(&tree(&[]), Path::new(KIT)).unwrap();
    let [folder] = &gone[..] else {
        panic!("a first folder that is gone keeps its record");
    };
    assert!(folder.below.is_empty() && folder.files.len() == 1);
    let start = |lookup: TemplateLookup| {
        let folders = lookup.folders(&current, Path::new(KIT)).unwrap();
        let starts = folders.iter().all(|folder| folder.start == Path::new(KIT));
        assert!(starts);
        let entries = folders
            .into_iter()
            .map(|folder| (folder.below, (folder.files, folder.folders)));
        entries.collect::<BTreeMap<_, _>>()
    };
    let names = |names: &[&str]| names.iter().map(|name| (*name).to_owned()).collect();
    assert_eq!(
        start(lookup(true, &["a.js", "c/d/b.js"])),
        BTreeMap::from([
            (
                String::new(),
                (names(&["a.js"]), names(&["c", "locked", "moved"]))
            ),
            ("c/".into(), (names(&[]), names(&["d"]))),
            ("c/d/".into(), (names(&["b.js"]), names(&[]))),
            ("moved/".into(), (names(&[]), names(&[]))),
        ])
    );
    assert_eq!(
        start(lookup(false, &["a.js"])),
        BTreeMap::from([(String::new(), (names(&["a.js"]), names(&[])))])
    );
}
