//! A comparison whose two sides load their configurations in different shapes.
//! The base commit and the working tree hold the same screens and stylesheets
//! of two parts, so only the configuration of a side decides which screens it
//! has.

use std::fs;

use mokly_model::namespace;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::public_metadata::{CatalogueChanges, ChangeKind};
use mokly_model::readers;

use crate::changes_support::{base, run, write};

/// The flat shape: the default root `specs`, with a rule that links
/// `styles.css`.
pub(super) const FLAT: &str = r#"{"review":{"base":"fixture-base"},"stylesheets":[{"match":"**/*.html","stylesheets":["styles.css"]}]}"#;

/// The parts shape: the part of `FLAT` first, then a part in `other`, whose
/// same rule links the `styles.css` of its own base folder.
pub(super) const PARTS: &str = r#"{"review":{"base":"fixture-base"},"parts":[{"stylesheets":[{"match":"**/*.html","stylesheets":["styles.css"]}]},{"dir":"other","stylesheets":[{"match":"**/*.html","stylesheets":["styles.css"]}]}]}"#;

/// The parts of `PARTS` in the other order. The part of `FLAT` and its root
/// then come second, so their index differs from the index in `FLAT`.
pub(super) const OTHER_PART_FIRST: &str = r#"{"review":{"base":"fixture-base"},"parts":[{"dir":"other","stylesheets":[{"match":"**/*.html","stylesheets":["styles.css"]}]},{"stylesheets":[{"match":"**/*.html","stylesheets":["styles.css"]}]}]}"#;

/// A screen that both sides render alike, which Changes does not list.
pub(super) const UNMODIFIED: CatalogueChanges = CatalogueChanges::Ready {
    kind: ChangeKind::Unmodified,
    included: false,
};

/// A screen that only the head side has.
pub(super) const ADDED: CatalogueChanges = CatalogueChanges::Ready {
    kind: ChangeKind::Added,
    included: true,
};

/// Build the working tree with the configuration `head` against a base commit
/// with the configuration `committed`, and read the catalogue index.
pub(super) fn build(committed: &str, head: &str) -> CatalogueReadModel {
    let directory = base(&[
        ("mokly.config.json", committed),
        ("styles.css", "p { color: teal; }"),
        (
            "specs/home.screen.html",
            "---\ntitle: Home\n---\n<p>Home</p>",
        ),
        ("other/styles.css", "p { color: plum; }"),
        (
            "other/specs/settings.screen.html",
            "---\ntitle: Settings\n---\n<p>Settings</p>",
        ),
    ]);
    let root = directory.path();
    write(root, "mokly.config.json", head);
    let output = run(root, &["build", "--out", ".context/site"]);
    assert_eq!(
        output.status.code(),
        Some(0),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    let index = root
        .join(".context/site")
        .join(namespace::viewer("index.json"));
    readers::index(&fs::read_to_string(index).unwrap()).unwrap()
}

/// The path and the Changes state of each current screen, in index order.
pub(super) fn screens(index: &CatalogueReadModel) -> Vec<(&str, CatalogueChanges)> {
    index
        .screens
        .iter()
        .map(|screen| {
            let entry = &screen.fields().entry;
            (entry.path.as_str(), entry.changes.clone())
        })
        .collect()
}

/// The paths of the removed entries, in index order.
pub(super) fn removed(index: &CatalogueReadModel) -> Vec<&str> {
    index
        .removed_entries
        .iter()
        .map(|removed| removed.entry.path())
        .collect()
}
