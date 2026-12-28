//! Repeated saves during rebuilds, with the native observer on a real folder.

use std::fs;
use std::path::Path;

use serve_watch_native_support::{Change, Serving, numbered};

#[path = "serve_watch_native_support.rs"]
mod serve_watch_native_support;

/// Replace the folder `place`.
fn replace(root: &Path, place: &str) {
    let [prepared, old] = ["prepared", "old"].map(|name| root.join(name));
    let _ = fs::remove_dir_all(&old);
    fs::create_dir_all(prepared.join("content")).unwrap();
    fs::rename(root.join(place), &old).unwrap();
    fs::rename(&prepared, root.join(place)).unwrap();
}

/// A new mode after a move hides the move on Linux.
fn hide(root: &Path, place: &str) {
    use std::os::unix::fs::PermissionsExt;
    fs::set_permissions(root.join(place), fs::Permissions::from_mode(0o750)).unwrap();
}

fn replace_hidden(root: &Path, _: usize) {
    replace(root, "group/x");
    hide(root, "group/x");
}

fn create_hidden(root: &Path, attempt: usize) {
    let folder = format!("group/{attempt}");
    fs::create_dir(root.join(&folder)).unwrap();
    hide(root, &folder);
}

/// Remove the link and make it again. The platform names two files then, and no folder.
fn link(root: &Path, target: &str) {
    fs::remove_file(root.join("linked")).unwrap();
    std::os::unix::fs::symlink(target, root.join("linked")).unwrap();
}

/// The platform names each of these saves, so each one counts.
#[tokio::test]
async fn each_save_below_a_rule_link_during_a_rebuild_starts_one() {
    let nothing: Change = |_, _| {};
    let same_target: Change = |root, _| link(root, "real");
    let moved: Change = |root, _| {
        replace(root, "real");
        std::os::unix::fs::symlink("real", root.join("next")).unwrap();
        fs::rename(root.join("next"), root.join("linked")).unwrap();
    };
    for (name, change) in [
        ("nothing", nothing),
        ("the link is made again", same_target),
        ("the real folder and the link move", moved),
    ] {
        let serving = &mut Serving::new().await;
        serving.rebuild(&|root| change(root, 0));
        serving.taken().await;
        let started = serving.saves("real/content/a.txt", "linked/content/a.txt");
        assert_eq!(started.await, [true; 3], "{name}");
    }
}

/// The limit for a recovered folder ends when the platform names a change that gives its watch.
#[tokio::test]
async fn each_save_in_a_recovered_folder_starts_a_rebuild_after_a_named_move() {
    let new_folder: Change = |root, _| fs::create_dir(root.join("group/other")).unwrap();
    let cases: [(&str, Change, Change, &str); 3] = [
        (
            "the folder moves again",
            replace_hidden,
            |root, _| replace(root, "group/x"),
            "group/x",
        ),
        (
            "a new folder starts a scan",
            create_hidden,
            new_folder,
            "group/{attempt}",
        ),
        (
            "a folder that no scan found yet moves before the scan",
            create_hidden,
            |root, attempt| {
                let folder = format!("group/{attempt}");
                fs::rename(root.join(&folder), root.join("away")).unwrap();
                fs::create_dir(root.join(&folder)).unwrap();
                hide(root, &folder);
                fs::create_dir(root.join("group/other")).unwrap();
            },
            "group/{attempt}",
        ),
    ];
    for (name, during, after, folder) in cases {
        let serving = &mut Serving::new().await;
        let attempt = serving.recover(during, folder).await;
        after(&serving.root, attempt);
        serving.taken().await;
        let path = numbered(folder, attempt) + "/a.txt";
        assert_eq!(serving.saves(&path, &path).await, [true; 3], "{name}");
    }
}

/// Only the recovery tells of these saves, so a plugin that makes one in each compile ends.
#[cfg(not(target_os = "macos"))]
#[tokio::test]
async fn a_save_that_only_the_recovery_shows_counts_once_during_rebuilds() {
    for (name, change, folder) in [
        ("a replaced folder", replace_hidden as Change, "group/x"),
        ("a new folder", create_hidden, "group/{attempt}"),
    ] {
        let serving = &mut Serving::new().await;
        let attempt = serving.recover(change, folder).await;
        let path = numbered(folder, attempt) + "/a.txt";
        let started = serving.saves(&path, &path).await;
        assert_eq!(started, [true, false, false], "{name}");
    }
}

/// The platform names no folder when a link gets another target like this. macOS names the link.
#[cfg(not(target_os = "macos"))]
#[tokio::test]
async fn a_save_behind_a_link_with_a_new_target_counts_once_during_rebuilds() {
    let serving = &mut Serving::new().await;
    fs::create_dir_all(serving.root.join("next/content")).unwrap();
    serving.taken().await;
    serving.rebuild(&|root| link(root, "next"));
    serving.taken().await;
    let started = serving.saves("next/content/a.txt", "linked/content/a.txt");
    assert_eq!(started.await, [true, false, false]);
}

/// Other source roots need a new observer, which watches each folder without a recovery.
#[tokio::test]
async fn a_new_observer_ends_the_limit_of_a_replaced_folder() {
    for late in [false, true] {
        let serving = &mut Serving::new().await;
        serving.recover(replace_hidden, "group/x").await;
        let source = serving.root.join("other");
        fs::create_dir(&source).unwrap();
        serving.config.roots[0].directory.clone_from(&source);
        serving.config.roots[0].identity = source;
        serving.rebuild(&|root| {
            if late {
                replace_hidden(root, 0);
            }
        });
        serving.taken().await;
        let path = "group/x/a.txt";
        assert_eq!(serving.saves(path, path).await, [true; 3], "{late}");
    }
}
