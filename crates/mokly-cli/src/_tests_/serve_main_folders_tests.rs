//! A folder of a source root that each load of `main.*` makes again starts rebuilds only until it
//! settles, and each edit in it starts one.

use std::sync::Arc;

use mokly_sidecar::storybook::{MainLoad, WrittenFile};
use mokly_watch::event::{Batch, Event, Kind};
use mokly_watch::observer::ObserverMock;
use unimock::{MockFn, Unimock, matching};

use super::Origin;
use super::serve_main_folders_support::{GEN, Lab};
use crate::serve_main_records::REBUILD_LIMIT;
use crate::serve_watch::WatchInputs;
use crate::serve_watch::serve_watch_tests::watch;

fn story(text: impl ToString) -> Vec<(String, String)> {
    vec![("a.stories.tsx".into(), text.to_string())]
}

#[test]
fn a_folder_that_a_load_makes_again_starts_rebuilds_until_it_settles() {
    let mut lab = Lab::new();
    assert_eq!(lab.rebuilds(|_| story("same")), 2);
    assert_eq!(lab.rebuilds(|_| story("same")), 1);
    assert_eq!(lab.rebuilds(|count| story(count.min(3))), 4);
    let nested = |count: u32| vec![(format!("{}/a.stories.tsx", count.min(3)), "same".into())];
    assert_eq!(lab.rebuilds(nested), 4);
}

#[test]
fn a_folder_that_never_settles_ends_until_an_edit_of_what_changes() {
    let names = |count| vec![(format!("{count}.stories.tsx"), "same".into())];
    let nested = |count| vec![(format!("{count}/deep/a.stories.tsx"), "same".into())];
    for (next, after) in [
        // A new name in the folder is no edit of the file whose text never settles.
        (story as fn(u32) -> Vec<_>, 2),
        (names, REBUILD_LIMIT),
        (nested, REBUILD_LIMIT),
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
        for path in [deep, "specs/gen/old.stories.tsx", "specs/gen/old/deep.tsx"] {
            assert_eq!(lab.origin(path, Kind::Membership), None, "{name}");
        }
        edit(&mut lab);
        let folder = lab.origin(GEN, Kind::Directory);
        assert_eq!(folder, Some(Origin::Edit), "{name}");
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
    for saved in [false, true] {
        let mut lab = Lab::new();
        for _ in 0..2 {
            lab.begin();
            lab.load(&[("a.stories.tsx", "a")]);
        }
        let folder = Event::new(lab.root.join(GEN), Kind::Directory);
        let disk = lab.disk.clone();
        let observer = Unimock::new((
            ObserverMock::take
                .next_call(matching!())
                .returns(vec![Ok(folder)]),
            ObserverMock::rescan
                .next_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| {
                    if saved {
                        let mut disk = disk.lock().unwrap();
                        disk.insert("specs/gen/b.stories.tsx".into(), ("b".into(), 9));
                    }
                    Ok(())
                })),
        ));
        let watch = watch(Arc::new(observer), lab.observers());
        {
            let mut state = watch.state.lock().unwrap();
            state.plan = lab.plan.clone();
            state.main_loads = lab.loads.clone();
        }
        let mut batch = Batch::default();
        let reporter = Arc::new(Unimock::new(()));
        assert_eq!(watch.drain(&mut batch, reporter).await, saved);
        assert_eq!(batch.events.len(), usize::from(saved));
    }
}
