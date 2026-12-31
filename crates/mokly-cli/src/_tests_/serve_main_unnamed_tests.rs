//! The paths that Serve asks each load of `main.*` to look at.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::sync::{Arc, Mutex};

use mokly_server::changes::{ChangeCancellation, ChangeToken};
use mokly_sidecar::methods::Call;
use mokly_sidecar::pool::PoolMock;
use mokly_sidecar::storybook::{
    FolderEntries, FoundPath, MainFolders, MainLoad, ReadStorybookParams, WrittenFile,
};
use mokly_sidecar::wire::MethodResult;
use mokly_watch::event::{Action, Kind};
use unimock::{MockFn, Unimock, matching};

use super::serve_main_entries_tests::Place;
use super::serve_main_folders_support::Lab as FolderLab;
use super::serve_main_loads_tests::Lab;
use super::{MainLoads, Origin};
use crate::serve_main_limits::REBUILD_LIMIT;
use crate::serve_pool::serve_pool_support::capacity;
use crate::serve_pool::{PoolScheduling, ServePool};

#[test]
fn only_a_request_of_the_working_tree_names_the_folders_of_main() {
    let place = Place::new();
    place.changes(None);
    fs::create_dir_all(place.root.join("specs/gen/deep")).unwrap();
    place.load(MainLoad {
        folders: BTreeMap::from([("specs/gen".into(), BTreeSet::from(["deep".into()]))]),
        ..MainLoad::default()
    });
    let named = Arc::new(Mutex::new(None));
    let request = |loads: &Arc<MainLoads>, base: Option<Arc<dyn ChangeCancellation>>| {
        let named = named.clone();
        let inner = PoolMock::request
            .next_call(matching!(_))
            .answers_arc(Arc::new({
                let named = named.clone();
                move |_, call| {
                    let Call::ReadStorybook(params) = call else {
                        panic!("another call")
                    };
                    *named.lock().unwrap() = params.main_folders;
                    Ok(MethodResult::Empty)
                }
            }));
        let inner = Arc::new(Unimock::new(inner));
        let pool = ServePool::new(inner, capacity(1)).with_main_loads(loads.clone());
        let call = Call::ReadStorybook(ReadStorybookParams {
            source_root: place.root.to_str().unwrap().into(),
            configuration_directory: ".".into(),
            folder: ".storybook".into(),
            repository_roots: vec![],
            module_resolution: Default::default(),
            optional: false,
            main_folders: None,
        });
        pool.pool(base).request(call).unwrap();
        named.lock().unwrap().take()
    };
    let folders = MainFolders {
        roots: BTreeSet::from(["specs".into()]),
        known: BTreeSet::from(["specs".into(), "specs/gen".into()]),
        paths: BTreeSet::new(),
    };
    assert_eq!(request(&place.loads, None), Some(folders));
    let base = Arc::new(ChangeToken::default());
    assert_eq!(request(&place.loads, Some(base)), None);
    assert_eq!(
        request(&Arc::default(), None),
        None,
        "Serve watches nothing"
    );
}

const FILE: &str = "specs/item.stories.tsx";

/// The paths that Serve names for the next load.
fn paths(lab: &Lab) -> Vec<String> {
    let folders = lab.loads.folders().unwrap();
    folders.paths.into_iter().collect()
}

/// A rebuild in which a process of the load writes `text` into `FILE`, or leaves it alone. The
/// load names the file only when Serve asks for it.
fn rebuild(lab: &Lab, text: Option<&str>) {
    lab.begin(true);
    let asked = paths(lab).contains(&FILE.into());
    if let Some(text) = text {
        lab.write(FILE, text);
    }
    let written = text.filter(|_| asked).map(|text| WrittenFile {
        path: FILE.into(),
        digest: Some(text.into()),
        state: Some(format!("1:1:{}:100", text.len())),
    });
    lab.loads.record(&MainLoad {
        source_root: lab.root.to_str().unwrap().into(),
        written: written.into_iter().collect(),
        helped: true,
        ..MainLoad::default()
    });
}

/// Take the event of `FILE`, and give its origin when it starts a rebuild.
fn takes(lab: &Lab) -> Option<Origin> {
    let origin = lab.origin(FILE, Kind::File);
    origin.inspect(|origin| {
        let path = lab.root.join(FILE);
        lab.loads.starts(&path, Action::Rebuild, *origin);
    })
}

#[test]
fn a_file_that_a_process_writes_in_its_place_settles() {
    let lab = Lab::new();
    lab.loads.watch(&lab.plan);
    let settles = || {
        rebuild(&lab, Some("made"));
        assert_eq!(takes(&lab), Some(Origin::Load));
        rebuild(&lab, Some("made"));
        assert_eq!(takes(&lab), None);
    };
    rebuild(&lab, Some("made"));
    assert_eq!(takes(&lab), Some(Origin::Edit), "no load names the file");
    settles();
    lab.write(FILE, "person");
    assert_eq!(takes(&lab), Some(Origin::Edit));
    settles();
    rebuild(&lab, Some("saved during the load"));
    assert_eq!(takes(&lab), Some(Origin::Load));
    settles();
    for number in 1..REBUILD_LIMIT {
        rebuild(&lab, Some(&number.to_string()));
        assert_eq!(takes(&lab), Some(Origin::Load));
    }
    rebuild(&lab, Some("last"));
    assert_eq!(takes(&lab), None, "the text never settles");
}

#[test]
fn serve_names_a_changed_path_for_ten_rebuilds() {
    let lab = Lab::new();
    lab.loads.watch(&lab.plan);
    lab.write(FILE, "person");
    assert_eq!(takes(&lab), Some(Origin::Edit));
    assert_eq!(paths(&lab), [""; 0], "no load started a process");
    rebuild(&lab, None);
    assert_eq!(takes(&lab), Some(Origin::Edit));
    let left_alone = |rebuilds| {
        for _ in 0..rebuilds {
            rebuild(&lab, None);
            assert_eq!(paths(&lab), [FILE]);
        }
    };
    left_alone(REBUILD_LIMIT - 1);
    rebuild(&lab, Some("made"));
    left_alone(REBUILD_LIMIT);
    rebuild(&lab, None);
    assert_eq!(paths(&lab), [""; 0]);
}

#[test]
fn serve_names_the_folder_in_which_each_load_makes_another_folder() {
    let lab = Lab::new();
    lab.loads.watch(&lab.plan);
    rebuild(&lab, None);
    let origin = lab.origin("specs/made-1", Kind::Directory);
    assert_eq!(origin, Some(Origin::Edit));
    for number in 0..=REBUILD_LIMIT {
        assert!(paths(&lab).contains(&"specs".into()));
        lab.begin(true);
        let entries = FolderEntries {
            found: Some(number.to_string()),
            left: (number + 1).to_string(),
        };
        lab.loads.record(&MainLoad {
            source_root: lab.root.to_str().unwrap().into(),
            entries: BTreeMap::from([("specs".into(), entries)]),
            helped: true,
            ..MainLoad::default()
        });
    }
    assert_eq!(paths(&lab), ["specs"]);
}

#[test]
fn a_new_folder_of_each_load_starts_rebuilds_up_to_the_limit() {
    let mut lab = FolderLab::new();
    lab.save("specs/page.html", "page");
    let rebuilds = |lab: &mut FolderLab| {
        for number in 1..100 {
            lab.begin();
            let (last, made) = (format!("specs/{}", number - 1), format!("specs/{number}"));
            let file = format!("{made}/file");
            lab.remove(&last);
            lab.save(&file, "same");
            let state = lab.disk.lock().unwrap()[&file].1;
            lab.loads.record(&MainLoad {
                source_root: lab.root.to_str().unwrap().into(),
                written: vec![
                    WrittenFile {
                        path: last.clone(),
                        ..WrittenFile::default()
                    },
                    WrittenFile {
                        path: file,
                        digest: Some("same".into()),
                        state: Some(format!("1:1:4:{state}")),
                    },
                ],
                folders: BTreeMap::from([(made.clone(), BTreeSet::from(["file".into()]))]),
                // A process made the folder, so the load knows no path in it.
                found: BTreeMap::<_, Option<FoundPath>>::from([(made.clone(), None)]),
                helped: true,
                ..MainLoad::default()
            });
            if !lab.takes(&[(&last, Kind::Directory), (&made, Kind::Directory)]) {
                return number;
            }
        }
        panic!("the rebuilds never end")
    };
    assert_eq!(rebuilds(&mut lab), REBUILD_LIMIT);
}

#[test]
fn a_file_that_is_gone_with_its_folder_names_the_folder_above() {
    for (event, folders) in [
        (
            "specs/made/deep/file",
            &["specs", "specs/made/deep/file"][..],
        ),
        ("specs/file", &["specs/file"]),
    ] {
        let mut lab = FolderLab::new();
        lab.loads.watch(&lab.plan);
        lab.save("specs/page.html", "page");
        lab.begin();
        lab.loads.record(&MainLoad {
            source_root: lab.root.to_str().unwrap().into(),
            helped: true,
            ..MainLoad::default()
        });
        let origin = lab.origin(event, Kind::Membership);
        assert_eq!(origin, Some(Origin::Edit));
        let named = lab.loads.folders().unwrap().paths;
        assert_eq!(named.iter().collect::<Vec<_>>(), folders);
    }
}
