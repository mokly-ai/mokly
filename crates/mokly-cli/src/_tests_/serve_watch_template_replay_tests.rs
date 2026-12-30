//! A match of a template import that changed before its folder got a watch replays.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::SystemTime;

use mokly_catalogue::render_sources::JavaScriptGeneration;
use mokly_source_interface::tree::{Child, FileKind, Node, SourceTreeMock};
use mokly_watch::error::Error;
use mokly_watch::event::{Event, Kind};
use mokly_watch::observer::{Observer, ObserverMock};
use mokly_watch::plan::{Entry, Plan};
use unimock::{MockFn, Unimock, matching};

use crate::serve_watch::serve_watch_stale_tests::{generation_of, replayed as replayed_to};
use crate::serve_watch::serve_watch_tests::{catalogue, prepared, watch};
use crate::serve_watch::{WatchInputs, watch_result};
use crate::serve_watch_events::serve_watch_templates_tests::{entry, kit};
use crate::serve_watch_files::{self, NativeObservers, Observers, ObserversMock};
use crate::serve_watch_plan::Coverage;

/// The names that changed in `kit` when it had no watch and holds `names` now.
fn replayed(names: &'static [&str]) -> Vec<PathBuf> {
    let events = replayed_at("/repo/kit", names);
    events.into_iter().map(|event| event.path).collect()
}

/// The events of `kit` when its real path is `real` now.
fn replayed_at(real: &'static str, names: &'static [&str]) -> Vec<Event> {
    let files = Unimock::new((
        ObserversMock::now
            .each_call(matching!())
            .returns(SystemTime::UNIX_EPOCH),
        ObserversMock::identity
            .some_call(matching!(_))
            .returns(Ok(Some(real.into()))),
        ObserversMock::entries
            .each_call(matching!(_))
            .answers_arc(Arc::new(|_, _| {
                Ok(names.iter().map(|name| (*name).into()).collect())
            })),
        ObserversMock::entry
            .each_call(matching!(_))
            .answers_arc(Arc::new(|_, path| {
                if names.iter().any(|name| path.ends_with(name)) {
                    entry(path)
                } else {
                    Entry::default()
                }
            })),
    ))
    .no_verify_in_drop();
    let lookups = [kit()];
    let coverage = Coverage {
        observed: BTreeSet::new(),
        unobserved: BTreeMap::new(),
        unobserved_directories: BTreeMap::new(),
        unobserved_templates: BTreeMap::from([(Path::new("/repo/kit"), &lookups[..])]),
        unobserved_ways: Vec::new(),
        reads: None,
    };
    let events = serve_watch_files::changed(&coverage, SystemTime::UNIX_EPOCH, &files);
    events.into_iter().map(Result::unwrap).collect()
}

#[test]
fn a_match_that_changed_before_the_watch_replays() {
    let paths = |names: &[&str]| -> Vec<PathBuf> {
        names
            .iter()
            .map(|name| Path::new("/repo/kit").join(name))
            .collect()
    };
    assert_eq!(replayed(&["a.js", "c", "notes.txt"]), paths(&[]));
    assert_eq!(
        replayed(&["a.js", "b.js", "c", "new"]),
        paths(&["b.js", "new"])
    );
    assert_eq!(replayed(&["c"]), paths(&["a.js"]));
    assert_eq!(replayed(&[]), paths(&["a.js", "c"]));
}

#[test]
fn a_folder_that_became_a_link_before_the_watch_replays() {
    let events = replayed_at("/repo/library", &["a.js", "c"]);
    let [event] = &events[..] else {
        panic!("one event for the folder: {events:?}");
    };
    assert_eq!(event.path, Path::new("/repo/kit"));
    assert_eq!(event.kind, Kind::Directory);
}

/// A template import can be the only new input of a candidate.
#[test]
fn a_candidate_replays_a_match_that_only_a_template_import_sees() {
    let mut catalogue = catalogue();
    catalogue.model.sources.clear();
    catalogue.javascript.generation = Some(JavaScriptGeneration {
        template_folders: BTreeMap::from([("kit".into(), vec![kit()])]),
        ..Default::default()
    });
    let events = Arc::new(Mutex::new(Vec::new()));
    let observer = Unimock::new((
        ObserverMock::observes
            .each_call(matching!(_))
            .answers(&|_, folder| folder != Path::new("/repo/kit")),
        ObserverMock::replace
            .next_call(matching!(_))
            .returns(Ok(())),
        replayed_to(events.clone()),
    ))
    .no_verify_in_drop();
    let files = Unimock::new((
        ObserversMock::now
            .each_call(matching!())
            .returns(SystemTime::UNIX_EPOCH),
        ObserversMock::identity
            .some_call(matching!(_))
            .returns(Ok(Some("/repo/kit".into()))),
        ObserversMock::entries
            .some_call(matching!(_))
            .returns(Ok(BTreeSet::from([
                "a.js".into(),
                "b.js".into(),
                "c".into(),
            ]))),
        ObserversMock::entry
            .each_call(matching!(_))
            .answers(&|_, path| entry(path)),
    ));
    let prepared = prepared("specs", generation_of(catalogue));
    let watch = watch(Arc::new(observer), files);
    watch.candidate(&prepared).unwrap();
    let paths = events
        .lock()
        .unwrap()
        .iter()
        .map(|event| event.path.clone())
        .collect::<Vec<_>>();
    assert_eq!(paths, [Path::new("/repo/kit/b.js")]);
}

/// The platform can limit the watches of the old and the new observer together.
#[test]
fn the_template_folders_of_the_old_observer_make_room_for_a_new_one() {
    let spared = Arc::new(Mutex::new(false));
    let (released, room) = (spared.clone(), spared.clone());
    let active = Unimock::new((
        ObserverMock::observes.each_call(matching!(_)).returns(true),
        ObserverMock::covers.some_call(matching!(_)).returns(true),
        ObserverMock::replace
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, plan: &Plan| {
                assert!(plan.template_folders().is_empty());
                assert!(plan.roots.contains(Path::new("/repo/specs")));
                *released.lock().unwrap() = true;
                Ok(())
            })),
    ));
    let next: Arc<dyn Observer> = Arc::new(Unimock::new(()));
    let attached = next.clone();
    let files = Unimock::new(
        ObserversMock::attach
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                if *room.lock().unwrap() {
                    Ok(attached.clone())
                } else {
                    watch_result(Err(Error::Rescan))
                }
            })),
    );
    let watch = watch(Arc::new(active), files);
    watch.state.lock().unwrap().plan.templates(
        &BTreeMap::from([("kit".into(), vec![kit()])]),
        &BTreeMap::new(),
        None,
        None,
    );
    let prepared = prepared("next", generation_of(catalogue()));
    let candidate = watch.candidate(&prepared).unwrap();
    assert!(Arc::ptr_eq(&candidate.observer, &next));
    assert!(watch.state.lock().unwrap().refresh, "a drain restores them");
}

#[test]
fn an_entry_is_a_folder_only_without_a_link() {
    let tree = Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                let (lexical_kind, kind) = match path.file_name().unwrap().to_str().unwrap() {
                    "file" => (FileKind::File, FileKind::File),
                    "folder" => (FileKind::Directory, FileKind::Directory),
                    "linked" => (FileKind::Symlink, FileKind::File),
                    "alias" => (FileKind::Symlink, FileKind::Directory),
                    _ => return Ok(None),
                };
                Ok(Some(Node {
                    identity: path.into(),
                    lexical_kind,
                    kind,
                }))
            }),
        SourceTreeMock::children
            .some_call(matching!(_))
            .answers(&|_, _| {
                Ok(vec![Child {
                    name: "folder".into(),
                    kind: FileKind::Directory,
                }])
            }),
    ));
    let files = NativeObservers(Arc::new(tree));
    let entry = |name: &str| {
        let entry = files.entry(&Path::new("/repo").join(name));
        (entry.file, entry.folder)
    };
    let entries = ["file", "folder", "linked", "alias", "gone"].map(entry);
    let (file, folder, none) = ((true, false), (false, true), (false, false));
    assert_eq!(entries, [file, folder, file, none, none]);
    let names = files.entries(Path::new("/repo")).unwrap();
    assert_eq!(names, BTreeSet::from(["folder".into()]));
}
