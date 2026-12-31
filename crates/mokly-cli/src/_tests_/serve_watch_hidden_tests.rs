//! A hidden folder move and a change behind a rule link start a rebuild without a loop.

use std::collections::BTreeMap;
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
    let retargeted = || {
        let target = name("releases");
        moving.disk.lock().unwrap().target.clone_from(&target);
        moving.event(&target, Kind::Directory);
    };
    let changes: [(&str, &dyn Fn()); 5] = [
        ("hidden move", &hidden),
        ("hidden move with a new name", &renamed),
        ("write behind a link", &written),
        ("new file behind a link", &added),
        ("new target of a link", &retargeted),
    ];
    for (name, change) in changes {
        for (own, kept) in [(0, None), (9_000, None), (0, Some(1))] {
            moving.disk.lock().unwrap().own = own;
            moving.disk.lock().unwrap().kept = kept;
            moving.watch.state.lock().unwrap().moves = Moves::default();
            moving.rebuild_with(false, &|| {});
            let mut started = Vec::new();
            for _ in 0..3 {
                moving.rebuild_with(false, change);
                started.push(moving.action().await.is_some());
            }
            assert_eq!(started, [true, false, false], "{name} {own} {kept:?}");
        }
        moving.disk.lock().unwrap().kept = None;
        if name.starts_with("new target") {
            continue;
        }
        change();
        assert_eq!(moving.action().await, Some(Action::Rebuild), "{name}");
    }
}

/// A hidden move below a root, also one that no rule takes, leaves the first move of the root.
#[tokio::test]
async fn a_hidden_move_does_not_use_up_the_named_move_of_its_root() {
    let moving = &Moving::new();
    moving.rebuild_with(false, &|| {});
    for (path, action) in [
        ("linked/folder", Some(Action::Rebuild)),
        ("group/content/new", Some(Action::Rebuild)),
        ("other", None),
    ] {
        moving.rebuild_with(false, &|| moving.hidden(path));
        assert_eq!(moving.action().await, action, "{path}");
    }
    for path in ["linked", ROOT, "real"] {
        moving.rebuild_with(false, &|| moving.event(path, Kind::Membership));
        assert_eq!(moving.action().await, Some(Action::Rebuild), "{path}");
    }
}

#[tokio::test]
async fn failed_rebuilds_with_the_same_change_end() {
    let moving = &Moving::new();
    let hidden = || moving.hidden("group/content/new");
    let written = || moving.event("real/late.txt", Kind::File);
    let changes: [&dyn Fn(); 2] = [&hidden, &written];
    for (change, kept) in changes
        .iter()
        .flat_map(|change| [(change, None), (change, Some(1))])
    {
        moving.disk.lock().unwrap().kept = kept;
        moving.watch.state.lock().unwrap().moves = Moves::default();
        moving.rebuild_with(false, &|| {});
        let mut rebuilds = 0;
        loop {
            moving.rebuild_with(true, change);
            rebuilds += 1;
            if rebuilds > 9 || moving.action().await.is_none() {
                break;
            }
        }
        assert_eq!(rebuilds, 2, "{kept:?}");
    }
}

/// Only the recovery tells of such a write, so a plugin that writes there must not loop. A write
/// that the platform names by itself always counts.
#[tokio::test]
async fn a_write_that_only_a_recovered_watch_shows_counts_once_during_rebuilds() {
    let path = "linked/folder/out.txt";
    let recovered: fn(&Moving) = |moving| moving.recovered("linked/folder/out.txt", Kind::File);
    let named: fn(&Moving) = |moving| moving.event("linked/folder/out.txt", Kind::File);
    for (write, fails, used, expected) in [
        (recovered, false, false, [true, false, false]),
        (recovered, true, false, [true, false, false]),
        (recovered, true, true, [true, false, false]),
        (named, false, false, [true, true, true]),
    ] {
        let moving = &Moving::new();
        moving.rebuild_with(false, &|| {});
        if used {
            moving.uses(path);
        }
        let mut started = Vec::new();
        for _ in 0..3 {
            moving.rebuild_with(fails, &|| write(moving));
            started.push(moving.action().await.is_some());
        }
        assert_eq!(started, expected, "{fails} {used}");
        write(moving);
        assert!(moving.action().await.is_some(), "{fails} {used}");
    }
}

/// After a failure, a file that no rule matches starts a rebuild too.
#[tokio::test]
async fn a_recovered_write_that_no_rule_matches_ends_after_a_failure() {
    let moving = &Moving::new();
    moving.rebuild_with(false, &|| {});
    moving.disk.lock().unwrap().kept = Some(1);
    let mut started = Vec::new();
    for _ in 0..3 {
        moving.rebuild_with(true, &|| moving.recovered("beside/trace.log", Kind::File));
        started.push(moving.action().await.is_some());
    }
    assert_eq!(started, [true, false, false]);
}

/// The limit of the recovered writes must not hide a move that Serve concludes from its times.
#[tokio::test]
async fn an_inferred_move_leaves_the_limit_of_the_recovered_writes_alone() {
    let inferred: fn(&Moving) = |moving| moving.inferred("linked/folder");
    let written: fn(&Moving) = |moving| moving.recovered("linked/folder/out.txt", Kind::File);
    for changes in [[inferred, written, written], [written, inferred, written]] {
        let moving = &Moving::new();
        moving.rebuild_with(false, &|| {});
        moving.uses("linked/folder/out.txt");
        let mut started = Vec::new();
        for change in changes {
            moving.rebuild_with(true, &|| change(moving));
            started.push(moving.action().await.is_some());
        }
        assert_eq!(started, [true, true, false]);
    }
}

/// A folder that only a scan for a hidden move finds gives events that need a limit.
#[tokio::test]
async fn only_a_change_that_the_platform_names_asks_for_a_named_scan() {
    let moving = &Moving::new();
    let scan = |change: &dyn Fn()| {
        moving.disk.lock().unwrap().scans.clear();
        change();
    };
    for (change, expected) in [
        (
            &(|| moving.event("other", Kind::Directory)) as &dyn Fn(),
            "rescan",
        ),
        (&|| moving.event(ROOT, Kind::Membership), "rescan"),
        (&|| moving.moved("other", Kind::Metadata), "recover"),
        (&|| moving.hidden(ROOT), "recover"),
        (&|| moving.inferred("other"), "recover"),
        (&|| moving.event("real/sub", Kind::Directory), "recover"),
        (&|| moving.event("real", Kind::Membership), "recover"),
        (
            &|| moving.recovered("other/new", Kind::Directory),
            "recover",
        ),
    ] {
        scan(change);
        moving.action().await;
        assert_eq!(moving.disk.lock().unwrap().scans, [expected]);
    }
    scan(&|| {
        moving.hidden(ROOT);
        moving.event("other", Kind::Directory);
    });
    moving.action().await;
    assert_eq!(moving.disk.lock().unwrap().scans, ["rescan"]);
}

/// The action that a required folder has without the move stays, also in each rebuild.
#[tokio::test]
async fn a_new_mode_after_a_move_keeps_the_action_of_a_required_folder() {
    for (kind, expected) in [(Kind::Metadata, Some(Action::Reload)), (Kind::Modify, None)] {
        let moving = &Moving::new();
        moving.rebuild_with(false, &|| {});
        let mut started = Vec::new();
        for _ in 0..3 {
            moving.rebuild_with(false, &|| moving.moved("group", kind));
            moving.uses("group/logo.svg");
            started.push(moving.action().await);
        }
        assert_eq!(started, [Some(Action::Rebuild), expected, expected]);
    }
}

/// Serve watches the folder above the real folder of a rule only to see a move.
#[tokio::test]
async fn a_file_beside_the_real_folder_of_a_rule_starts_no_failed_build_again() {
    let moving = &Moving::new();
    let links = BTreeMap::from([("/repo/linked".into(), "/repo/logs/content".into())]);
    moving.watch.state.lock().unwrap().plan.link_rules(&links);
    moving.rebuild_with(true, &|| {});
    for (path, action) in [
        ("logs/trace.log", None),
        ("logs/content/a.txt", Some(Action::Rebuild)),
        ("beside/trace.log", Some(Action::Rebuild)),
    ] {
        moving.event(path, Kind::File);
        assert_eq!(moving.action().await, action, "{path}");
    }
}

/// The event of a write can come after the first look that follows its rebuild. A time ahead of the
/// clock then hides that the write came during the rebuild.
#[tokio::test]
async fn a_write_behind_a_link_with_a_time_ahead_of_the_clock_counts_once() {
    for (own, expected) in [(0, [true, true]), (9_000, [true, false])] {
        let moving = &Moving::new();
        moving.disk.lock().unwrap().own = own;
        moving.rebuild_with(false, &|| {});
        assert_eq!(moving.action().await, None);
        let mut started = Vec::new();
        for _ in 0..2 {
            moving.event("real/late.txt", Kind::File);
            started.push(moving.action().await.is_some());
        }
        assert_eq!(started, expected, "{own}");
    }
}
