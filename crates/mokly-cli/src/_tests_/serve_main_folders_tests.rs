//! A folder of a source root that each load of `main.*` makes again starts rebuilds only until it
//! settles, and each edit in it starts one.

use std::sync::Arc;

use mokly_sidecar::storybook::{FoundPath, MainLoad, WrittenFile};
use mokly_watch::event::{Action, Batch, Event, Kind};
use mokly_watch::observer::ObserverMock;
use mokly_watch::plan::Plan;
use unimock::{MockFn, Unimock, matching};

use super::Origin;
use super::serve_main_folders_support::{GEN, Lab};
use crate::serve_main_limits::REBUILD_LIMIT;
use crate::serve_watch::WatchInputs;
use crate::serve_watch::serve_watch_tests::watch;

fn story(text: impl ToString) -> Vec<(String, String)> {
    vec![("a.stories.tsx".into(), text.to_string())]
}

#[test]
fn a_folder_that_a_load_makes_again_starts_rebuilds_until_it_settles() {
    for unwatched in [false, true] {
        let mut lab = Lab::new();
        lab.unwatched = unwatched;
        assert_eq!(lab.rebuilds(|_| story("same")), 2);
        assert_eq!(lab.rebuilds(|_| story("same")), 1);
        assert_eq!(lab.rebuilds(|count| story(count.min(3))), 4);
        let nested = |count: u32| vec![(format!("{}/a.stories.tsx", count.min(3)), "same".into())];
        assert_eq!(lab.rebuilds(nested), 4);
    }
}

#[test]
fn a_folder_above_that_a_person_replaces_ends_the_limit() {
    let mut lab = Lab::new();
    assert_eq!(lab.rebuilds(story), REBUILD_LIMIT);
    lab.remove("specs");
    assert!(lab.takes(&[("specs", Kind::Directory)]));
    assert_eq!(lab.rebuilds(story), REBUILD_LIMIT);
}

#[test]
fn a_folder_that_never_settles_ends_until_an_edit_of_what_changes() {
    let names = |count| vec![(format!("{count}.stories.tsx"), "same".into())];
    let nested = |count| vec![(format!("{count}/deep/a.stories.tsx"), "same".into())];
    // Each file settles for one load, and the folder never does.
    let in_turn = |count: u32| {
        let file = |name: &str, count| (format!("{name}.stories.tsx"), u32::to_string(&count));
        vec![file("a", count / 2), file("b", count.div_ceil(2))]
    };
    for (next, after) in [
        // A new name in the folder is no edit of the file whose text never settles.
        (story as fn(u32) -> Vec<_>, 2),
        (names, REBUILD_LIMIT),
        (nested, REBUILD_LIMIT),
        (in_turn, REBUILD_LIMIT),
    ] {
        let mut lab = Lab::new();
        assert_eq!(lab.rebuilds(next), REBUILD_LIMIT);
        assert!(lab.takes(&[("specs/page.html", Kind::File)]));
        assert_eq!(lab.rebuilds(|count| next(count + 100)), 1);
        lab.save("specs/gen/person.stories.tsx", "person");
        assert!(lab.takes(&[("specs/gen/person.stories.tsx", Kind::Membership)]));
        assert_eq!(lab.rebuilds(|count| next(count + 200)), after);
    }
}

#[test]
fn each_edit_after_a_load_is_an_edit_of_the_folder() {
    let deep = "specs/gen/deep/b.stories.tsx";
    for (name, edit) in [
        (
            "a new file",
            (|lab| lab.save("specs/gen/c.stories.tsx", "person")) as fn(&mut Lab),
        ),
        ("a changed file", |lab| {
            lab.save("specs/gen/deep/b.stories.tsx", "person");
        }),
        ("the same text in another file", |lab| {
            lab.save("specs/gen/deep/b.stories.tsx", "b");
        }),
        ("a removed file", |lab| {
            lab.remove("specs/gen/deep/b.stories.tsx");
        }),
        ("a removed folder", |lab| lab.remove("specs/gen/deep")),
        ("a removed top folder", |lab| lab.remove("specs/gen")),
        ("a folder that moved in", |lab| {
            lab.save("specs/gen/new/c.stories.tsx", "person");
        }),
    ] {
        let mut lab = Lab::new();
        for _ in 0..2 {
            lab.begin();
            lab.load(&[("a.stories.tsx", "a"), ("deep/b.stories.tsx", "b")]);
        }
        for path in [GEN, "specs/gen/deep"] {
            assert_eq!(lab.origin(path, Kind::Directory), None, "{name}");
        }
        assert_eq!(lab.origin(deep, Kind::Membership), None, "{name}");
        edit(&mut lab);
        let folder = lab.origin(GEN, Kind::Directory);
        assert_eq!(folder, Some(Origin::Edit), "{name}");
    }
}

#[test]
fn a_file_that_comes_and_goes_after_a_load_is_an_edit() {
    let mut lab = Lab::new();
    lab.save("specs/gen/old/deep.stories.tsx", "old");
    for (load, old) in [(1, Origin::Load), (2, Origin::Edit)] {
        lab.begin();
        lab.load(&[("a.stories.tsx", "a")]);
        for path in ["specs/gen/old", "specs/gen/old/deep.stories.tsx"] {
            let origin = lab.origin(path, Kind::Membership);
            assert_eq!(origin, Some(old), "{path} after load {load}");
        }
        let person = lab.origin("specs/gen/person.stories.tsx", Kind::Membership);
        assert_eq!(person, Some(Origin::Edit), "load {load}");
    }
}

#[test]
fn a_link_in_the_place_of_a_file_is_an_edit() {
    let mut lab = Lab::new();
    for _ in 0..2 {
        lab.begin();
        lab.load(&[("a.stories.tsx", "a")]);
    }
    let file = "specs/gen/a.stories.tsx";
    assert_eq!(lab.origin(file, Kind::Membership), None);
    lab.links.lock().unwrap().insert(file.into());
    for path in [file, GEN] {
        assert_eq!(lab.origin(path, Kind::Directory), Some(Origin::Edit));
    }
}

#[test]
fn an_empty_folder_that_goes_away_is_an_edit() {
    let mut lab = Lab::new();
    for _ in 0..2 {
        lab.begin();
        lab.load(&[]);
    }
    assert_eq!(lab.origin(GEN, Kind::Directory), None);
    lab.remove(GEN);
    assert_eq!(lab.origin(GEN, Kind::Directory), Some(Origin::Edit));
}

/// A folder that no load makes counts only the names that start a rebuild there.
#[test]
fn a_new_name_in_each_load_limits_only_the_names_of_its_folder() {
    let lab = Lab::new();
    let load = |file: &str, text: &str, found: Option<&str>| {
        lab.disk
            .lock()
            .unwrap()
            .insert(file.into(), (text.into(), 1));
        let state = |text: &str| format!("1:1:{}:1", text.len());
        lab.loads.record(&MainLoad {
            source_root: lab.root.to_str().unwrap().into(),
            written: vec![WrittenFile {
                path: file.into(),
                digest: Some(text.into()),
                state: Some(state(text)),
            }],
            found: [(file.into(), found.map(|text| FoundPath::File(state(text))))].into(),
            ..MainLoad::default()
        });
    };
    let mut rebuilds = 0;
    for count in 0..20 {
        lab.begin();
        load(&format!("scratch-{count}"), "", None);
        let file = format!("specs/{count}.stories.tsx");
        load(&file, "", None);
        rebuilds += 1;
        if !lab.takes(&[(&file, Kind::Membership)]) {
            break;
        }
    }
    assert_eq!(rebuilds, REBUILD_LIMIT);
    assert!(lab.takes(&[("specs/page.html", Kind::File)]));
    lab.begin();
    load("specs/title.txt", "new", Some("old text"));
    load("made.txt", "", None);
    for path in ["specs/title.txt", "made.txt"] {
        assert_eq!(lab.origin(path, Kind::Membership), Some(Origin::Load));
    }
}

#[test]
fn an_edit_that_the_next_load_removes_starts_a_rebuild() {
    for (file, helped) in [
        ("specs/gen/a.stories.tsx", false),
        ("specs/gen/person.stories.tsx", false),
        ("specs/gen/person.stories.tsx", true),
    ] {
        let mut lab = Lab::new();
        lab.helped = helped;
        assert_eq!(lab.rebuilds(|_| story("same")), 2);
        lab.begin();
        // Serve did not see this save yet, and the rebuild can have read it.
        lab.save(file, "person");
        lab.load(&[("a.stories.tsx", "same")]);
        assert!(lab.takes(&[(file, Kind::Membership), (GEN, Kind::Directory)]));
        assert_eq!(lab.rebuilds(|_| story("same")), 1);
    }
}

#[test]
fn a_folder_that_a_load_makes_and_removes_starts_no_rebuild() {
    let lab = Lab::new();
    for name in ["specs/gen-1", "specs/gen-2"] {
        lab.begin();
        lab.loads.record(&MainLoad {
            source_root: lab.root.to_str().unwrap().into(),
            written: vec![WrittenFile {
                path: name.into(),
                ..WrittenFile::default()
            }],
            found: [(name.into(), None)].into(),
            ..MainLoad::default()
        });
        assert_eq!(lab.origin(name, Kind::Directory), None);
        let file = format!("{name}/a.stories.tsx");
        assert_eq!(lab.origin(&file, Kind::Membership), None);
    }
}

/// The new folder has no watch yet when Serve first looks at it.
#[tokio::test]
async fn a_save_before_the_watch_of_the_new_folder_starts_a_rebuild() {
    for (saved, kind) in [
        (false, Kind::Directory),
        (true, Kind::Directory),
        // A new mode of the folder hides its move.
        (true, Kind::Metadata),
    ] {
        let mut lab = Lab::new();
        for _ in 0..2 {
            lab.begin();
            lab.load(&[("a.stories.tsx", "a")]);
        }
        let mut folder = Event::new(lab.root.join(GEN), kind);
        folder.moved = kind == Kind::Metadata;
        let disk = lab.disk.clone();
        let attach = Arc::new(move |_: &Unimock, _: &Plan| {
            if saved {
                let mut disk = disk.lock().unwrap();
                disk.insert("specs/gen/b.stories.tsx".into(), ("b".into(), 9));
            }
            Ok(())
        });
        let observer = Unimock::new((
            ObserverMock::take
                .next_call(matching!())
                .returns(vec![Ok(folder)]),
            ObserverMock::rescan
                .each_call(matching!(_))
                .answers_arc(attach.clone()),
            ObserverMock::recover
                .each_call(matching!(_))
                .answers_arc(attach),
        ))
        .no_verify_in_drop();
        let watch = watch(Arc::new(observer), lab.observers());
        {
            let mut state = watch.state.lock().unwrap();
            state.plan = lab.plan.clone();
            // An input below the folder, whose build ended before.
            let folder = lab.root.join(GEN);
            state.plan.ancestors.insert(folder, Action::Rebuild);
            state.main_loads = lab.loads.clone();
        }
        let mut batch = Batch::default();
        let reporter = Arc::new(Unimock::new(()));
        assert_eq!(watch.drain(&mut batch, reporter).await, saved);
        assert_eq!(batch.events.len(), usize::from(saved));
    }
}
