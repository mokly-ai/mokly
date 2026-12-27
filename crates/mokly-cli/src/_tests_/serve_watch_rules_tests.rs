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

#[test]
fn a_rule_folder_keeps_the_real_folder_behind_its_nearest_link() {
    let files = Unimock::new((
        ObserversMock::identity
            .each_call(matching!(_))
            .answers(&|_, path| {
                let path = path.strip_prefix("/repo").unwrap().to_str().unwrap();
                Ok(match path {
                    "" | "plain" => Some(at(path)),
                    "linked" => Some(at("real")),
                    "outside" => Some("/elsewhere".into()),
                    _ => None,
                })
            }),
        ObserversMock::is_link
            .each_call(matching!(_))
            .answers(&|_, path| path == at("dangling") || path == at("new")),
    ));
    let mut config = config("specs");
    let folders = [
        "plain",
        "linked",
        "linked/later",
        "outside",
        "dangling",
        "dangling/later",
        "new",
        "missing",
    ];
    config.input.watch = Some(WatchConfig {
        debounce_ms: None,
        rules: Some(vec![WatchRule {
            action: WatchAction::Rebuild,
            paths: folders.map(|folder| format!("{folder}/**")).to_vec(),
        }]),
    });
    let previous = BTreeMap::from([
        (at("linked"), at("before")),
        (at("dangling"), at("gone")),
        (at("missing"), at("removed")),
    ]);
    let expected = BTreeMap::from([
        (at("linked"), at("real")),
        (at("linked/later"), at("real/later")),
        (at("dangling"), at("gone")),
    ]);
    assert_eq!(links(&config, &previous, &files), expected);
}
