//! Only a rule folder that a link leads to another folder of the repository has a real folder.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use mokly_catalogue::config_types::{WatchAction, WatchConfig, WatchRule};
use unimock::{MockFn, Unimock, matching};

use super::links;
use crate::serve_watch::serve_watch_tests::config;
use crate::serve_watch_files::ObserversMock;

fn at(path: &str) -> PathBuf {
    Path::new("/repo").join(path)
}

/// `path` below the repository with `/` separators.
fn inside(path: &Path) -> Option<String> {
    let path = path.strip_prefix("/repo").ok()?;
    Some(path.to_str().unwrap().replace('\\', "/"))
}

#[test]
fn a_rule_folder_has_the_real_folder_that_its_links_lead_to_also_a_missing_one() {
    let files = Unimock::new((
        ObserversMock::identity
            .each_call(matching!(_))
            .answers(&|_, path| {
                let Some(path) = inside(path) else {
                    return Ok(Some(path.into()));
                };
                Ok(match &*path {
                    "" | "plain" | "next" | "refs" | "releases" | "releases/v1" => Some(at(&path)),
                    "refs/current" => Some(at("releases/v1")),
                    "linked" => Some(at("real")),
                    "outside" => Some("/elsewhere".into()),
                    _ => None,
                })
            }),
        ObserversMock::link
            .each_call(matching!(_))
            .answers(&|_, path| {
                Some(match &*inside(path)? {
                    "dangling" => "chained".into(),
                    "chained" => "./plain/../next/v2".into(),
                    "circle" => "circle".into(),
                    "beside" => "refs/current/../output".into(),
                    _ => return None,
                })
            }),
    ));
    let mut config = config("specs");
    let folders = [
        "plain",
        "linked",
        "linked/later",
        "outside",
        "dangling",
        "dangling/later",
        "circle",
        "beside",
        "missing",
    ];
    config.input.watch = Some(WatchConfig {
        debounce_ms: None,
        rules: Some(vec![WatchRule {
            action: WatchAction::Rebuild,
            paths: folders.map(|folder| format!("{folder}/**")).to_vec(),
        }]),
    });
    // Windows takes `current/..` out of the target before it follows the link `current`.
    let beside = if cfg!(windows) {
        "refs/output"
    } else {
        "releases/output"
    };
    let expected = BTreeMap::from([
        (at("beside"), at(beside)),
        (at("linked"), at("real")),
        (at("linked/later"), at("real/later")),
        (at("dangling"), at("next/v2")),
        (at("dangling/later"), at("next/v2/later")),
    ]);
    assert_eq!(links(&config, &files), expected);
}
