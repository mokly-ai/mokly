//! A rule whose folder lies behind a link matches the changes that carry the real path.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use mokly_catalogue::config_types::{WatchAction, WatchRule};

use crate::event::{Action, Event, Kind};
use crate::plan::Plan;
use crate::plan_tests::config;

fn at(path: &str) -> PathBuf {
    Path::new("/repo").join(path)
}

/// The plan of `rules`, whose folders `linked` and `styles` lead to `real` and `dist/styles`.
fn plan(rules: &[(WatchAction, &str)]) -> Plan {
    let mut config = config();
    let rules = rules.iter().map(|(action, path)| WatchRule {
        action: action.clone(),
        paths: vec![(*path).into()],
    });
    config.input.watch.as_mut().unwrap().rules = Some(rules.collect());
    let mut plan = Plan::new(&config, &[], &[], &BTreeSet::new()).unwrap();
    plan.link_rules(&BTreeMap::from([
        (at("linked"), at("real")),
        (at("styles"), at("dist/styles")),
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
        ("linked", Some(Action::Reload)),
        ("real", Some(Action::Reload)),
        ("dist/styles", Some(Action::Rebuild)),
        ("other", None),
    ] {
        let event = Event::new(at(path), Kind::Directory);
        assert_eq!(plan.moved(&event), action, "{path}");
        assert_eq!(plan.roots.contains(&at(path)), action.is_some(), "{path}");
    }
    let links = BTreeMap::from([
        (at("linked"), at("real")),
        (at("styles"), at("dist/styles")),
    ]);
    assert_eq!(plan.rule_links(), &links);
}

/// The scan of the written path enters such a folder, so the scan of the real path does too.
#[test]
fn the_scan_enters_a_denied_real_folder_only_behind_a_rule_link() {
    let plan = plan(&[(WatchAction::Rebuild, "styles/**")]);
    for (path, pruned) in [
        ("dist/styles", false),
        ("dist/styles/deep", false),
        ("dist/styles/node_modules", true),
        ("dist/other", true),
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
