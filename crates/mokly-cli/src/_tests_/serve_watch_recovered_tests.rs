//! The limit for the writes that only a recovered watch shows, and where it ends.

use mokly_watch::event::Kind;

use crate::serve_watch_moves::serve_watch_moves_tests::Moving;

/// Whether each of three rebuilds that write `path` starts the next one. Each generation uses the
/// file `used`.
async fn writes(moving: &Moving, path: &str, used: Option<&str>) -> [bool; 3] {
    let mut started = [false; 3];
    for started in &mut started {
        moving.rebuild_with(false, &|| moving.event(path, Kind::File));
        if let Some(used) = used {
            moving.uses(used);
        }
        *started = moving.action().await.is_some();
    }
    started
}

fn watched(moving: &Moving, folder: &str) {
    let folder = format!("/repo/{folder}").into();
    moving.disk.lock().unwrap().watched.insert(folder);
}

/// Only the new watch tells of such a write, so a plugin that moves the folder and writes there in
/// each compile must not loop. The move starts one rebuild, and the first write after it another.
#[tokio::test]
async fn a_write_that_only_a_recovered_watch_shows_counts_once_during_rebuilds() {
    for (folder, kind, watch, written) in [
        (
            "linked/folder",
            Kind::Modify,
            "linked/folder",
            "linked/folder/out.txt",
        ),
        ("real", Kind::Directory, "linked", "linked/out.txt"),
    ] {
        for (follows, used, expected) in [
            (false, false, [true, true, false]),
            (false, true, [true, true, false]),
            (true, false, [true, true, true]),
        ] {
            let moving = &Moving::new();
            watched(moving, watch);
            moving.disk.lock().unwrap().follows = follows;
            moving.rebuild_with(false, &|| {});
            let mut started = Vec::new();
            for _ in 0..3 {
                moving.rebuild_with(false, &|| {
                    moving.moved(folder, kind);
                    moving.event(written, Kind::File);
                });
                if used {
                    moving.uses(written);
                }
                started.push(moving.action().await.is_some());
            }
            assert_eq!(started, expected, "{folder} {follows} {used}");
            moving.event(written, Kind::File);
            assert!(moving.action().await.is_some(), "{folder}");
        }
    }
}

/// A named move gives the folder its watch without the recovery, so each later write counts.
#[tokio::test]
async fn a_named_move_ends_the_limit_of_a_replaced_folder() {
    for (path, kind, expected) in [
        ("linked/folder", Kind::Directory, [true; 3]),
        ("linked", Kind::Membership, [true; 3]),
        ("linked/other", Kind::Directory, [true, false, false]),
        ("linked/folder/sub", Kind::Directory, [true, false, false]),
        ("linked/folder", Kind::File, [true, false, false]),
    ] {
        let moving = &Moving::new();
        watched(moving, "linked/folder");
        moving.rebuild_with(false, &|| {});
        moving.rebuild_with(false, &|| moving.hidden("linked/folder"));
        moving.action().await;
        moving.event(path, kind);
        moving.action().await;
        let started = writes(moving, "linked/folder/out.txt", None).await;
        assert_eq!(started, expected, "{path} {kind:?}");
    }
}

/// A scan for a named change, or a used file in the folder, gives a new folder its watch.
#[tokio::test]
async fn a_scan_or_a_used_file_ends_the_limit_of_a_new_folder() {
    let (limited, free) = ([true, false, false], [true; 3]);
    let used = Some("linked/new/logo.svg");
    for (path, kind, used, expected) in [
        ("beside", Kind::File, None, limited),
        ("beside", Kind::File, used, free),
        ("beside", Kind::Directory, None, free),
        ("group/content", Kind::Membership, None, free),
        ("linked/new/sub", Kind::Directory, None, limited),
        ("real/sub", Kind::Directory, None, limited),
        ("real", Kind::Membership, None, limited),
    ] {
        let moving = &Moving::new();
        moving.rebuild_with(false, &|| {});
        let new = "/repo/linked/new".into();
        moving.disk.lock().unwrap().appeared.push(new);
        moving.rebuild_with(false, &|| moving.hidden("linked/new"));
        moving.action().await;
        moving.event(path, kind);
        moving.action().await;
        let started = writes(moving, "linked/new/out.txt", used).await;
        assert_eq!(started, expected, "{path} {kind:?} {used:?}");
    }
}

/// Only a move that a plugin can make in each compile needs the limit.
#[tokio::test]
async fn a_folder_that_moves_outside_a_rebuild_gets_no_limit() {
    let moving = &Moving::new();
    watched(moving, "linked/folder");
    let new = "/repo/linked/new".into();
    moving.disk.lock().unwrap().appeared.push(new);
    moving.rebuild_with(false, &|| {});
    moving.action().await;
    for folder in ["linked/folder", "linked/new"] {
        moving.hidden(folder);
        moving.action().await;
        let started = writes(moving, &format!("{folder}/out.txt"), None).await;
        assert_eq!(started, [true; 3], "{folder}");
    }
}
