//! A file can come and go in a folder that a load of `main.*` made before the folder has a watch.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use mokly_source_interface::read_states::{FileState, FileStatesMock, ReadStates};
use mokly_watch::event::{Action, Event, Kind};
use unimock::{MockFn, Unimock, matching};

use super::Origin;
use super::serve_main_folders_support::{GEN, Lab};
use crate::serve_watch_plan::Coverage;

fn lab(loads: usize) -> Lab {
    let mut lab = Lab::new();
    for _ in 0..loads {
        lab.begin();
        lab.load(&[("a.stories.tsx", "a")]);
    }
    lab
}

#[test]
fn a_failure_starts_one_rebuild_for_the_folder_until_an_edit() {
    let mut lab = lab(2);
    let folder = Event::new(lab.root.join(GEN), Kind::Directory);
    assert_eq!(lab.loads.retry(&folder, false, &lab.observers()), None);
    assert_eq!(
        lab.loads.retry(&folder, true, &lab.observers()),
        Some(Origin::Load)
    );
    lab.loads
        .starts(&folder.path, Action::Rebuild, Origin::Load);
    lab.begin();
    lab.load(&[("a.stories.tsx", "a")]);
    assert_eq!(
        lab.loads.retry(&folder, true, &lab.observers()),
        None,
        "the next one failed"
    );
    assert!(lab.takes(&[("specs/page.html", Kind::File)]));
    lab.begin();
    assert_eq!(
        lab.loads.retry(&folder, true, &lab.observers()),
        None,
        "no load made it"
    );
    lab.load(&[("a.stories.tsx", "a")]);
    assert_eq!(
        lab.loads.retry(&folder, true, &lab.observers()),
        Some(Origin::Load)
    );
}

#[test]
fn a_file_of_the_catalogue_that_left_the_folder_is_an_edit() {
    let mut lab = lab(2);
    let [kept, gone, other] = [
        "specs/gen/a.stories.tsx",
        "specs/gen/b.stories.tsx",
        "specs/c.stories.tsx",
    ]
    .map(|file| lab.root.join(file));
    let left = Arc::new(AtomicBool::new(false));
    let states = Unimock::new(
        FileStatesMock::state
            .each_call(matching!(_))
            .answers_arc(Arc::new({
                let (left, kept) = (left.clone(), kept.clone());
                move |_, path| {
                    let present = path == kept || !left.load(Ordering::Relaxed);
                    Ok(present.then(|| FileState::from("1:1:1:1".to_owned())))
                }
            })),
    );
    let reads = ReadStates::new(Arc::new(states));
    for path in [&kept, &gone, &other] {
        reads.observe(path);
    }
    left.store(true, Ordering::Relaxed);
    let coverage = Coverage {
        observed: BTreeSet::from([&*kept, &*gone, &*other]),
        unobserved: BTreeMap::new(),
        unobserved_directories: BTreeMap::new(),
        unobserved_templates: BTreeMap::new(),
        unobserved_ways: Vec::new(),
        reads: Some(&reads),
    };
    let events = |lab: &Lab| {
        let events = lab.loads.unwatched(&coverage).into_iter();
        events.map(|event| event.unwrap()).collect::<Vec<_>>()
    };
    assert_eq!(events(&lab), [Event::new(gone.clone(), Kind::File)]);
    let origin = lab.origin("specs/gen/b.stories.tsx", Kind::File);
    assert_eq!(origin, Some(Origin::Edit));
    lab.begin();
    assert_eq!(events(&lab), [], "the folder has its watch again");
    lab.load(&[("a.stories.tsx", "a")]);
    assert_eq!(events(&lab).len(), 1);
}
