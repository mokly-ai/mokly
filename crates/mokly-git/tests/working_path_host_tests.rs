//! Git status for working paths that only macOS or Windows spells or links in this way.
#![cfg(any(target_os = "macos", windows))]

use std::fs;

use mokly_git::identity::RepoPath;
use mokly_git::repository::WorkingPathStatus;

mod support;

use support::Fixture;

#[test]
fn working_path_status_finds_an_index_name_in_another_case() {
    let source = Fixture::new();
    source.write("skin.css", b"submodule");
    source.commit();
    let fixture = Fixture::new();
    fixture.write("theme/Skin.css", b"tracked");
    fixture.write("theme/CAF\u{c9}.css", b"tracked");
    fixture.write("CAF\u{c9}/skin.css", b"tracked");
    fixture.git(&[
        "-c",
        "protocol.file.allow=always",
        "submodule",
        "add",
        source.root().to_str().unwrap(),
        "vendor/Theme",
    ]);
    fixture.commit();
    fixture.write(
        ".gitignore",
        "/theme/skin.css\n/theme/caf\u{e9}.css\n/caf\u{e9}/\n/theme/fresh.css\n".as_bytes(),
    );
    fixture.write("theme/fresh.css", b"ignored");
    let root = fixture.root();
    fs::rename(root.join("theme/Skin.css"), root.join("theme/skin.css")).unwrap();
    fs::rename(
        root.join("theme/CAF\u{c9}.css"),
        root.join("theme/caf\u{e9}.css"),
    )
    .unwrap();
    fs::rename(root.join("CAF\u{c9}"), root.join("caf\u{e9}")).unwrap();
    fs::rename(root.join("vendor/Theme"), root.join("vendor/theme")).unwrap();
    let paths = [
        "theme/skin.css",
        "theme/caf\u{e9}.css",
        "caf\u{e9}/skin.css",
        "vendor/theme/skin.css",
        "theme/fresh.css",
    ];
    // Git for Windows tells the two file names apart, but not the two folders.
    let letters = if cfg!(windows) {
        WorkingPathStatus::Ignored
    } else {
        WorkingPathStatus::Tracked
    };

    let expected = if root.join("THEME").exists() {
        [
            WorkingPathStatus::Tracked,
            letters,
            WorkingPathStatus::Tracked,
            WorkingPathStatus::Submodule(path("vendor/Theme")),
            WorkingPathStatus::Ignored,
        ]
    } else {
        [
            WorkingPathStatus::Ignored,
            WorkingPathStatus::Ignored,
            WorkingPathStatus::Ignored,
            WorkingPathStatus::NestedRepository(path("vendor/theme")),
            WorkingPathStatus::Ignored,
        ]
    };
    assert_eq!(statuses(&fixture, &paths), expected);
}

#[cfg(windows)]
#[test]
fn working_path_status_reads_a_junction_as_a_folder() {
    let fixture = Fixture::new();
    fixture.write("source/skin.css", b"tracked target");
    fixture.write(".gitignore", b"/generated/\n");
    fixture.commit();
    fixture.git(&["init", "-b", "main", "checkout"]);
    fixture.write("checkout/skin.css", b"nested");
    for (link, target) in [
        ("generated", "source"),
        ("fresh", "source"),
        ("nested", "checkout"),
    ] {
        let made = std::process::Command::new("cmd")
            .args(["/c", "mklink", "/J", link, target])
            .current_dir(fixture.root())
            .output()
            .unwrap();
        assert!(made.status.success(), "{made:?}");
    }

    assert_eq!(
        statuses(
            &fixture,
            &[
                "generated/skin.css",
                "GENERATED/skin.css",
                "fresh/skin.css",
                "nested/skin.css",
                "source/skin.css",
            ]
        ),
        [
            WorkingPathStatus::Ignored,
            WorkingPathStatus::Ignored,
            WorkingPathStatus::Untracked,
            WorkingPathStatus::NestedRepository(path("nested")),
            WorkingPathStatus::Tracked,
        ]
    );
}

fn path(value: &str) -> RepoPath {
    RepoPath::parse(value).unwrap()
}

fn statuses(fixture: &Fixture, paths: &[&str]) -> Vec<WorkingPathStatus> {
    let paths: Vec<_> = paths.iter().map(|value| path(value)).collect();
    let classified = fixture.repository().working_path_statuses(&paths).unwrap();
    classified.into_iter().map(|path| path.status).collect()
}
