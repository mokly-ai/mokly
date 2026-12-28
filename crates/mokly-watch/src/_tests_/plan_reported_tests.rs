//! A folder that a failed plugin run reported joins a plan like the folders of a good result.

use std::collections::BTreeSet;
use std::path::Path;

use mokly_css::dependencies::{DirectoryDependency, PluginInput};

use crate::event::{Action, Event, Kind};
use crate::plan::Plan;
use crate::plan_tests::config;

fn reported(path: &str, glob: &str) -> DirectoryDependency {
    DirectoryDependency {
        path: path.into(),
        glob: glob.into(),
        origin: PluginInput {
            import: None,
            plugin: "fixture".into(),
            stylesheet: "theme.css".into(),
        },
    }
}

fn plan(directories: &[DirectoryDependency]) -> Plan {
    Plan::new(&config(), &[], directories, &BTreeSet::new()).unwrap()
}

fn root(path: &str) -> bool {
    Path::new(path).starts_with("/repo/dist/rules")
}

#[test]
fn a_later_folder_gives_the_events_of_a_folder_that_the_plan_began_with() {
    let folder = reported("dist/rules", "**/*.txt");
    let began = plan(std::slice::from_ref(&folder));
    let mut extended = plan(&[]);
    extended.directory(&folder).unwrap();
    assert!(extended.same_roots(&began));
    for (path, kind, action) in [
        ("dist/rules/new.txt", Kind::File, Some(Action::Rebuild)),
        ("dist/rules/deep/new.txt", Kind::File, Some(Action::Rebuild)),
        ("dist/rules/deep", Kind::Directory, Some(Action::Rebuild)),
        ("dist/rules/note.md", Kind::File, None),
        ("dist/rules/node_modules/new.txt", Kind::File, None),
        ("dist/new.txt", Kind::File, None),
    ] {
        let path = Path::new("/repo").join(path);
        let event = Event::new(path.clone(), kind);
        for plan in [&began, &extended] {
            assert_eq!(plan.classify(&event), action, "{path:?}");
            assert_eq!(
                plan.moved(&event).is_some(),
                began.moved(&event).is_some(),
                "{path:?}"
            );
        }
    }
    assert!(!extended.denied(Path::new("/repo/dist"), true));
}

#[test]
fn a_pattern_that_does_not_compile_leaves_the_plan_as_it_was() {
    let mut extended = plan(&[]);
    let folder = reported("rules", "{");
    assert!(extended.directory(&folder).is_err());
    assert!(extended.same_roots(&plan(&[])));
}

/// The attachment of a candidate keeps the watch of the folder until the adoption. A later
/// failure of the same attempt keeps the failed plan, and nothing attaches its folders again.
#[test]
fn a_candidate_keeps_the_watch_of_the_folders_of_the_active_plan() {
    let mut active = plan(&[]);
    active
        .directory(&reported("dist/rules", "**/*.txt"))
        .unwrap();
    let mut candidate = plan(&[]);
    candidate.extend_required(&active);
    assert!(candidate.same_roots(&active));
    let roots: Vec<_> = candidate
        .roots
        .iter()
        .filter_map(|path| path.to_str())
        .collect();
    assert!(roots.into_iter().any(root));
    assert!(!candidate.pruned(Path::new("/repo/dist/rules"), true));
}
