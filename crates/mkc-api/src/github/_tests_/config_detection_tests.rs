//! The match, order, cap and completeness rules of config path detection.

use mkc_github_interface::repositories::Tree;

use crate::github::config_detection::detect;
use crate::github::views::ConfigPaths;

fn owned(paths: &[&str]) -> Vec<String> {
    paths.iter().map(|path| (*path).to_owned()).collect()
}

fn tree(paths: &[&str], truncated: bool) -> Tree {
    Tree {
        paths: owned(paths),
        truncated,
    }
}

#[test]
fn only_valid_mokly_configs_outside_node_modules_match() {
    let long = format!("{}/mokly.config.json", "a".repeat(500));
    let detected = detect(tree(
        &[
            "apps/web/mokly.config.json",
            "apps/web/package.json",
            "apps/web/my-mokly.config.json",
            "apps/web/Mokly.config.json",
            "apps/web/mokly.config.json.bak",
            "node_modules/preset/mokly.config.json",
            "apps/web/node_modules/preset/mokly.config.json",
            "apps/node_modules_cache/mokly.config.json",
            "apps/a:b/mokly.config.json",
            "apps\\web/mokly.config.json",
            "apps/we\tb/mokly.config.json",
            &long,
            "mokly.config.json",
        ],
        false,
    ));
    assert_eq!(
        detected,
        ConfigPaths {
            paths: owned(&[
                "mokly.config.json",
                "apps/node_modules_cache/mokly.config.json",
                "apps/web/mokly.config.json",
            ]),
            complete: true,
        }
    );
}

#[test]
fn configs_sort_by_segment_count_then_byte_order() {
    let detected = detect(tree(
        &[
            "b/mokly.config.json",
            "a/b/mokly.config.json",
            "é/mokly.config.json",
            "mokly.config.json",
            "a/mokly.config.json",
            "B/mokly.config.json",
        ],
        false,
    ));
    assert_eq!(
        detected.paths,
        owned(&[
            "mokly.config.json",
            "B/mokly.config.json",
            "a/mokly.config.json",
            "b/mokly.config.json",
            "é/mokly.config.json",
            "a/b/mokly.config.json",
        ])
    );
}

#[test]
fn the_cap_keeps_the_first_twenty_and_a_cut_config_makes_the_list_incomplete() {
    let names: Vec<String> = (0..21)
        .rev()
        .map(|index| format!("p{index:02}/mokly.config.json"))
        .collect();
    let all: Vec<&str> = names.iter().map(String::as_str).collect();
    let first_twenty: Vec<String> = (0..20)
        .map(|index| format!("p{index:02}/mokly.config.json"))
        .collect();
    let twenty = detect(tree(&all[1..], false));
    assert_eq!(twenty.paths, first_twenty);
    assert!(twenty.complete);
    let twenty_one = detect(tree(&all, false));
    assert_eq!(twenty_one.paths, first_twenty);
    assert!(!twenty_one.complete);
}

#[test]
fn a_truncated_tree_keeps_its_configs_and_is_incomplete() {
    assert_eq!(
        detect(tree(&["mokly.config.json"], true)),
        ConfigPaths {
            paths: owned(&["mokly.config.json"]),
            complete: false,
        }
    );
}
