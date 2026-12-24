//! A listing answers only for children whose real path it shows.

use std::path::Path;
use std::sync::Arc;

use mokly_source_interface::tree::{Child, FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use super::ListedProjections;

fn node(identity: &str, lexical_kind: FileKind, kind: FileKind) -> Node {
    Node {
        identity: identity.into(),
        lexical_kind,
        kind,
    }
}

#[test]
fn a_listing_answers_for_later_regular_files_inside_the_bounds_only() {
    let source = Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok(match path.to_str().unwrap() {
                    "/repo" | "/deps/one" | "/deps/two" => Some(node(
                        path.to_str().unwrap(),
                        FileKind::Directory,
                        FileKind::Directory,
                    )),
                    "/repo/linked" => Some(node(
                        "/deps/library",
                        FileKind::Symlink,
                        FileKind::Directory,
                    )),
                    "/repo/linked/link.js" => Some(node(
                        "/deps/store/link.js",
                        FileKind::Symlink,
                        FileKind::File,
                    )),
                    "/repo/linked/first.js" => Some(node(
                        "/deps/library/first.js",
                        FileKind::File,
                        FileKind::File,
                    )),
                    "/repo/linked/missing.js" => None,
                    other => panic!("{other} needs no projection of its own"),
                })
            }),
        SourceTreeMock::children
            .next_call(matching!((path) if *path == Path::new("/deps/library")))
            .returns(Ok(vec![
                Child {
                    name: "index.js".into(),
                    kind: FileKind::File,
                },
                Child {
                    name: "link.js".into(),
                    kind: FileKind::Symlink,
                },
            ])),
    ));
    let tree = ListedProjections::new(Arc::new(source), ["/repo".into()]);
    for (path, expected) in [
        (
            "/repo/linked/first.js",
            Some(node(
                "/deps/library/first.js",
                FileKind::File,
                FileKind::File,
            )),
        ),
        (
            "/repo/linked/index.js",
            Some(node(
                "/deps/library/index.js",
                FileKind::File,
                FileKind::File,
            )),
        ),
        (
            "/repo/linked/link.js",
            Some(node(
                "/deps/store/link.js",
                FileKind::Symlink,
                FileKind::File,
            )),
        ),
        ("/repo/linked/missing.js", None),
        (
            "/deps/one",
            Some(node("/deps/one", FileKind::Directory, FileKind::Directory)),
        ),
        (
            "/deps/two",
            Some(node("/deps/two", FileKind::Directory, FileKind::Directory)),
        ),
    ] {
        assert_eq!(tree.project(Path::new(path)).unwrap(), expected, "{path}");
    }
}
