//! A stored name is the entry that the host opens for a loaded name.

use std::collections::BTreeSet;
use std::path::Path;

use unimock::{MockFn, Unimock, matching};

use super::{Folders, select};
use crate::disk::DiskMock;
use crate::identity::RepoPath;

#[test]
fn select_takes_the_same_name_first_and_then_the_only_similar_name() {
    for (part, names, stored) in [
        ("Skin.css", vec!["other.css", "skin.css"], Some("skin.css")),
        ("Skin.css", vec!["skin.css", "Skin.css"], Some("Skin.css")),
        (
            "CAF\u{c9}",
            vec!["cafe\u{301}", "cafe"],
            Some("cafe\u{301}"),
        ),
        (
            "caf\u{e9}",
            vec!["Caf\u{e9}", "Cafe\u{301}"],
            Some("Caf\u{e9}"),
        ),
        ("STRASSE", vec!["Strasse", "Stra\u{df}e"], Some("Strasse")),
        ("SKIN.css", vec!["skin.css", "Skin.css"], None),
        ("Skin.css", vec!["other.css"], None),
    ] {
        let names: BTreeSet<_> = names.into_iter().map(str::to_owned).collect();
        assert_eq!(select(part, &names), stored, "{part} in {names:?}");
    }
}

#[test]
fn a_name_is_separate_when_its_folder_stores_another_with_the_same_composed_name() {
    let disk = Unimock::new(
        DiskMock::names
            .each_call(matching!(_))
            .answers(&|_, folder| {
                [
                    ("/repo/theme", ["t\u{e9}", "te\u{301}"].as_slice()),
                    ("/repo/plain", &["t\u{e9}"]),
                    ("/repo/partial", &["\u{e9}e\u{301}", "e\u{301}\u{e9}"]),
                ]
                .iter()
                .find(|(path, _)| folder == Path::new(path))
                .unwrap()
                .1
                .iter()
                .map(ToString::to_string)
                .collect()
            }),
    );
    let mut folders = Folders::new(&disk, Path::new("/repo"));
    let mut separate = |path, composed| folders.separate(&RepoPath::parse(path).unwrap(), composed);

    assert!(separate("theme/te\u{301}/a.css", "theme/t\u{e9}/a.css"));
    assert!(!separate("plain/te\u{301}/a.css", "plain/t\u{e9}/a.css"));
    assert!(separate("partial/\u{e9}e\u{301}", "partial/\u{e9}\u{e9}"));
}
