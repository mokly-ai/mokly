//! A hidden folder move and a change behind a rule link start a rebuild without a loop.

use std::path::Path;

use mokly_watch::event::{Action, Kind};

use super::Moves;
use super::serve_watch_moves_tests::{Moving, ROOT};

#[tokio::test]
async fn a_hidden_move_or_a_change_behind_a_rule_link_starts_a_rebuild() {
    let moving = Moving::new();
    moving.rebuild_with(false, &|| {});
    for path in ["group", ROOT, "group/content/new", "real"] {
        moving.hidden(path);
        assert_eq!(moving.action().await, Some(Action::Rebuild), "{path}");
    }
    moving.hidden("other");
    assert_eq!(moving.action().await, None);
    moving.event("real/late.txt", Kind::Membership);
    let paths = moving.batch().await.events.into_keys();
    let written = Path::new("/repo/linked/late.txt").to_path_buf();
    assert_eq!(paths.collect::<Vec<_>>(), [written]);
}

/// A plugin can choose a new name in each compile, and set a time ahead of the clock.
#[tokio::test]
async fn the_same_change_in_each_rebuild_starts_one_rebuild_only() {
    let moving = &Moving::new();
    let count = std::cell::Cell::new(0);
    let name = |folder: &str| {
        count.set(count.get() + 1);
        format!("{folder}/{}", count.get())
    };
    let hidden = || moving.hidden("group/content/new");
    let renamed = || moving.hidden(&name(ROOT));
    let written = || moving.event("real/late.txt", Kind::File);
    let added = || moving.event(&name("real"), Kind::Membership);
    let changes: [(&str, &dyn Fn()); 4] = [
        ("hidden move", &hidden),
        ("hidden move with a new name", &renamed),
        ("write behind a link", &written),
        ("new file behind a link", &added),
    ];
    for (name, change) in changes {
        for own in [0, 9_000] {
            moving.disk.lock().unwrap().own = own;
            moving.watch.state.lock().unwrap().moves = Moves::default();
            moving.rebuild_with(false, &|| {});
            let mut started = Vec::new();
            for _ in 0..3 {
                moving.rebuild_with(false, change);
                started.push(moving.action().await.is_some());
            }
            assert_eq!(started, [true, false, false], "{name} {own}");
        }
        moving.disk.lock().unwrap().own = 0;
        change();
        assert_eq!(moving.action().await, Some(Action::Rebuild), "{name}");
    }
}

#[tokio::test]
async fn failed_rebuilds_with_the_same_change_end() {
    let moving = &Moving::new();
    let hidden = || moving.hidden("group/content/new");
    let written = || moving.event("real/late.txt", Kind::File);
    let changes: [&dyn Fn(); 2] = [&hidden, &written];
    for change in changes {
        moving.rebuild_with(false, &|| {});
        let mut rebuilds = 0;
        loop {
            moving.rebuild_with(true, change);
            rebuilds += 1;
            if rebuilds > 9 || moving.action().await.is_none() {
                break;
            }
        }
        assert_eq!(rebuilds, 2);
    }
}
