//! The links to the folder of a template import get an optional watch in the repository only.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use mokly_css::dependencies::{DirectoryDependency, PluginInput};

use crate::plan::{Limit, Plan, TemplateWay, TemplateWays};
use crate::plan_tests::config;

fn ways(written: &str, places: &[&str]) -> TemplateWays {
    let places = places
        .iter()
        .map(|place| (PathBuf::from(place), Some("../v1".into())));
    let way = TemplateWay {
        directory: "/repo/v1".into(),
        places: places.collect(),
        limit: Limit::None,
    };
    BTreeMap::from([(written.into(), way)])
}

fn plan(ways: &TemplateWays) -> Plan {
    let mut plan = Plan::new(&config(), &[], &[], &BTreeSet::new()).unwrap();
    plan.follow_templates(ways);
    plan
}

#[test]
fn a_link_to_a_template_folder_is_an_optional_target() {
    let link = Path::new("/repo/links/cur");
    let ways = ways(
        "/repo/links/cur",
        &["/repo/links/cur", "/outside/way", "/repo/mokly-static/way"],
    );
    let mut plan = plan(&ways);
    let targets = plan.targets();
    assert!(targets.contains(link));
    assert!(!targets.contains(Path::new("/outside/way")));
    assert!(!targets.contains(Path::new("/repo/mokly-static/way")));
    let folder = Path::new("/repo/links");
    assert!(plan.spares(link, folder));
    assert!(plan.leads_to_template(link) && plan.leads_to_template(folder));
    assert!(plan.only_template(folder));
    assert!(plan.has_templates());
    let spare = plan.without_templates();
    assert!(!spare.has_templates() && !spare.targets().contains(link));
    plan.resolution(
        &BTreeSet::from(["links/cur".into()]),
        &BTreeMap::new(),
        &BTreeMap::new(),
        None,
        None,
    );
    assert!(!plan.spares(link, folder), "a file needs its parent");
}

#[test]
fn a_change_at_a_link_or_above_it_leads_through_it() {
    let plan = plan(&ways("/repo/src/l", &["/repo/src/l", "/repo/links/mid"]));
    let through = |path: &str| plan.ways_through(Path::new(path)).count();
    let beside = "/repo/links/MID";
    for path in [
        "/repo/src/l",
        "/repo/links/mid",
        beside,
        "/repo/links",
        "/repo",
    ] {
        assert_eq!(through(path), 1, "{path}");
    }
    for path in ["/repo/links/mid/below", "/repo/v1"] {
        assert_eq!(through(path), 0, "{path}");
    }
}

#[test]
fn the_links_of_the_active_plan_stay_until_the_next_one_is_adopted() {
    let written = "/repo/src/l";
    let active = plan(&ways(written, &["/repo/src/l", "/repo/links/old"]));
    let mut next = plan(&ways(written, &["/repo/src/l", "/repo/links/new"]));
    next.extend_required(&active);
    for place in ["src/l", "links/old", "links/new"] {
        let place = Path::new("/repo").join(place);
        assert!(next.targets().contains(&place), "{}", place.display());
    }
}

#[test]
fn a_root_that_comes_after_a_way_admits_its_places() {
    let folder = "/repo/.mokly-export-reservations/input";
    let link = &format!("{folder}/cur");
    let mut plan = plan(&ways("/repo/src/l", &[link]));
    assert!(!plan.has_templates() && !plan.targets().contains(Path::new(link)));
    let report = DirectoryDependency {
        path: folder.strip_prefix("/repo/").unwrap().into(),
        glob: "**/*.txt".into(),
        origin: PluginInput {
            import: None,
            plugin: "fixture".into(),
            stylesheet: "style.css".into(),
        },
    };
    plan.directory(&report).unwrap();
    assert!(plan.has_templates() && plan.targets().contains(Path::new(link)));
    assert!(plan.leads_to_template(Path::new(folder)));
}
