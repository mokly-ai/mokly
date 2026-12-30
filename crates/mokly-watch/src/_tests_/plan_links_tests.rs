//! A rule whose folder lies behind a link matches the changes that carry the real path.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use mokly_catalogue::config_types::{ResolvedConfig, WatchAction, WatchRule};

use crate::event::{Action, Event, Kind};
use crate::plan::Plan;
use crate::plan_tests::config;

fn at(path: &str) -> PathBuf {
    Path::new("/repo").join(path)
}

fn ruled(rules: &[(WatchAction, &str)]) -> ResolvedConfig {
    let mut config = config();
    let rules = rules.iter().map(|(action, path)| WatchRule {
        action: *action,
        paths: vec![(*path).into()],
    });
    config.input.watch.as_mut().unwrap().rules = Some(rules.collect());
    config
}

/// The plan of `rules`, whose folders `linked` and `styles` lead to `real` and `dist/styles`.
fn plan(rules: &[(WatchAction, &str)]) -> Plan {
    let mut plan = Plan::new(&ruled(rules), &[], &[], &BTreeSet::new()).unwrap();
    plan.link_rules(&BTreeMap::from([
        (at("linked"), at("real")),
        (at("styles"), at("dist/styles")),
        (at("built"), at("mokly-static")),
        (at("unknown"), at("other")),
    ]));
    plan
}

#[test]
fn a_change_behind_a_link_takes_the_written_path_and_the_action_of_its_rule() {
    let plan = plan(&[
        (WatchAction::Ignore, "linked/cache/**"),
        (WatchAction::Reload, "linked/icons/**"),
        (WatchAction::Rebuild, "linked/**/*.txt"),
        (WatchAction::Rebuild, "styles/**"),
        (WatchAction::Rebuild, "built/**"),
    ]);
    for (path, kind, expected) in [
        (
            "real/a.txt",
            Kind::File,
            Some(("linked", "linked/a.txt", Action::Rebuild)),
        ),
        (
            "real/icons/a.svg",
            Kind::File,
            Some(("linked", "linked/icons/a.svg", Action::Reload)),
        ),
        (
            "dist/styles/a",
            Kind::File,
            Some(("styles", "styles/a", Action::Rebuild)),
        ),
        ("real/cache/a.txt", Kind::File, None),
        ("real/a.svg", Kind::File, None),
        ("real/node_modules/a.txt", Kind::File, None),
        ("linked/a.txt", Kind::File, None),
        ("other/a.txt", Kind::File, None),
        ("mokly-static/a.txt", Kind::File, None),
        ("mokly-static", Kind::Directory, None),
    ] {
        let linked = plan.behind_link(&Event::new(at(path), kind));
        let found = linked.map(|linked| (linked.rule.to_path_buf(), linked.path, linked.action));
        let expected = expected.map(|(rule, path, action)| (at(rule), at(path), action));
        assert_eq!(found, expected, "{path}");
    }
}

#[test]
fn the_real_folder_of_a_rule_is_a_root_with_the_action_of_the_rule() {
    let plan = plan(&[
        (WatchAction::Reload, "linked/**"),
        (WatchAction::Rebuild, "styles/**"),
    ]);
    for (path, action) in [
        ("real", Some(("linked", Action::Reload))),
        ("dist/styles", Some(("styles", Action::Rebuild))),
        ("dist", Some(("styles", Action::Rebuild))),
        ("other", None),
    ] {
        for kind in [Kind::Directory, Kind::Membership] {
            let event = Event::new(at(path), kind);
            let linked = plan.behind_link(&event);
            let found = linked.map(|linked| (linked.path, linked.action));
            assert_eq!(found, action.map(|(rule, action)| (at(rule), action)));
        }
    }
    for path in ["real", "dist/styles/a"] {
        let moved = plan.moved(&Event::new(at(path), Kind::Directory));
        assert_eq!(moved, None, "{path} is no root of its own");
        assert_eq!(plan.root_of(&at(path)), at(path));
    }
    assert!(plan.roots.contains(&at("real")) && plan.roots.contains(&at("dist/styles")));
}

/// A failed rebuild starts again for a file in a folder that another input watches.
#[test]
fn only_a_folder_that_no_other_input_watches_belongs_to_a_rule_link() {
    let config = ruled(&[
        (WatchAction::Rebuild, "linked/**"),
        (WatchAction::Rebuild, "styles/**"),
    ]);
    let used = BTreeSet::from(["dist/styles/used/a.css".into()]);
    let mut plan = Plan::new(&config, &[], &[], &used).unwrap();
    plan.link_rules(&BTreeMap::from([
        (at("linked"), at("specs/shared")),
        (at("styles"), at("logs/dist/styles")),
    ]));
    for (path, only) in [
        ("logs", true),
        ("logs/dist", true),
        ("logs/dist/styles/deep", true),
        ("specs/shared", false),
        ("specs/shared/deep", false),
        ("styles", false),
        ("dist/styles/used", false),
        ("other", false),
        ("", false),
    ] {
        assert_eq!(plan.only_linked(&at(path)), only, "{path}");
    }
}

#[test]
fn a_new_target_of_a_rule_link_keeps_the_other_roots() {
    let rules = [(WatchAction::Rebuild, "linked/**")];
    let first = plan(&rules);
    let mut second = Plan::new(&ruled(&rules), &[], &[], &BTreeSet::new()).unwrap();
    second.link_rules(&BTreeMap::from([(at("linked"), at("next"))]));
    assert_ne!(first.roots, second.roots);
    assert!(first.same_roots(&second));
    second.link_rules(&BTreeMap::from([(at("linked"), at("specs"))]));
    assert!(
        first.same_roots(&second),
        "a root that another input gives stays"
    );
    assert!(!first.same_roots(&plan(&[(WatchAction::Rebuild, "other/**")])));
}

/// The scan of the written path enters such a folder, so the scan of the real path does too.
#[test]
fn the_scan_enters_a_denied_real_folder_only_behind_a_rule_link() {
    let plan = plan(&[
        (WatchAction::Rebuild, "styles/**"),
        (WatchAction::Rebuild, "built/**"),
    ]);
    for (path, pruned) in [
        ("dist/styles", false),
        ("dist/styles/deep", false),
        ("dist/styles/node_modules", true),
        ("dist/other", true),
        ("mokly-static", true),
    ] {
        assert_eq!(plan.pruned(&at(path), true), pruned, "{path}");
    }
}

#[test]
fn only_the_folders_of_rules_that_start_an_action_need_a_lookup() {
    let mut config = config();
    config.input.watch.as_mut().unwrap().rules = Some(vec![
        WatchRule {
            action: WatchAction::Ignore,
            paths: vec!["ignored/**".into()],
        },
        WatchRule {
            action: WatchAction::Rebuild,
            paths: vec!["one/deep/**".into(), "two/*.txt".into()],
        },
    ]);
    let folders = Plan::rule_folders(&config);
    assert_eq!(folders, BTreeSet::from([at("one/deep"), at("two")]));
    config.input.watch = None;
    assert!(Plan::rule_folders(&config).is_empty());
}

#[test]
fn a_folder_above_two_real_folders_has_the_stronger_action_of_their_rules() {
    for actions in [
        [WatchAction::Reload, WatchAction::Rebuild],
        [WatchAction::Rebuild, WatchAction::Reload],
    ] {
        let config = ruled(&[(actions[0], "one/**"), (actions[1], "two/**")]);
        let mut plan = Plan::new(&config, &[], &[], &BTreeSet::new()).unwrap();
        plan.link_rules(&BTreeMap::from([
            (at("one"), at("shared/one")),
            (at("two"), at("shared/two")),
        ]));
        let moved = Event::new(at("shared"), Kind::Directory);
        let linked = plan.behind_link(&moved).unwrap();
        assert_eq!(linked.action, Action::Rebuild);
    }
}
