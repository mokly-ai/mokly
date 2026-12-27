//! A folder that moves at a root or above it gets the action of the roots that it can hold.

use std::collections::BTreeSet;
use std::path::Path;

use mokly_catalogue::config_types::{WatchAction, WatchRule};
use mokly_css::dependencies::{DirectoryDependency, PluginInput};

use crate::event::{Action, Event, Kind};
use crate::plan::Plan;
use crate::plan_tests::config;

#[test]
fn a_moved_folder_has_the_strongest_action_of_the_roots_at_and_below_it() {
    let directory = DirectoryDependency {
        path: "shared/content".into(),
        glob: "*.txt".into(),
        origin: PluginInput {
            import: None,
            plugin: "fixture".into(),
            stylesheet: "theme.css".into(),
        },
    };
    let mut config = config();
    config.input.watch.as_mut().unwrap().rules = Some(vec![
        WatchRule {
            action: WatchAction::Reload,
            paths: vec!["shared/assets/icons/**".into()],
        },
        WatchRule {
            action: WatchAction::Ignore,
            paths: vec!["ignored/files/**".into()],
        },
    ]);
    let plan = Plan::new(&config, &[], &[directory], &BTreeSet::new()).unwrap();
    for (path, action) in [
        ("shared", Some(Action::Rebuild)),
        ("shared/content", Some(Action::Rebuild)),
        ("shared/assets", Some(Action::Reload)),
        ("shared/assets/icons", Some(Action::Reload)),
        ("dist", Some(Action::Rebuild)),
        ("shared/other", None),
        ("ignored", None),
    ] {
        let path = Path::new("/repo").join(path);
        let moved = |kind| plan.moved(&Event::new(path.clone(), kind));
        for kind in [Kind::Directory, Kind::Membership] {
            assert_eq!(moved(kind), action, "{path:?} {kind:?}");
        }
        assert_eq!(moved(Kind::File), None, "{path:?}");
    }
}

#[test]
fn a_path_belongs_to_the_deepest_root_above_it() {
    let plan = Plan::new(&config(), &[], &[], &BTreeSet::new()).unwrap();
    for (path, root) in [
        ("/repo/specs/cards/new", "/repo/specs"),
        ("/repo/tokens", "/repo/tokens"),
        ("/outside/folder", "/outside/folder"),
    ] {
        assert_eq!(plan.root_of(Path::new(path)), Path::new(root));
    }
}
