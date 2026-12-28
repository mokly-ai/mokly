//! Inbox operations preserve the latest descriptor and report errors without stopping flow.

use std::collections::BTreeSet;
use std::path::PathBuf;

use crate::event::{Event, Kind};
use crate::observer::Inbox;

#[test]
fn burst_coalescing_retains_the_last_descriptor_and_every_other_path() {
    let inbox = Inbox::default();
    for kind in [Kind::File, Kind::Directory, Kind::Rename] {
        inbox.send(Ok(Event::new("/repo/file".into(), kind)));
    }
    inbox.send(Ok(Event::new("/repo/second".into(), Kind::File)));
    let events = inbox.take();
    assert_eq!(events.len(), 2);
    assert_eq!(events[0].as_ref().unwrap().kind, Kind::Rename);
    assert!(inbox.take().is_empty());
}

#[test]
fn a_later_change_of_a_path_keeps_the_mark_of_a_move_before_it() {
    use Kind::{Directory, File, Membership, Modify, Rename};
    for (kinds, kind, moved) in [
        (vec![Modify], Modify, false),
        (vec![Modify, Modify], Modify, false),
        (vec![Directory], Directory, false),
        (vec![Directory, Modify], Modify, true),
        (vec![Rename, Modify, Modify], Modify, true),
        (vec![Rename, File], File, true),
        (vec![Directory, Membership], Membership, true),
        (vec![Membership, Modify], Modify, true),
        (vec![File, Modify], Modify, false),
        (vec![Modify, Directory], Directory, false),
    ] {
        let inbox = Inbox::default();
        for kind in &kinds {
            inbox.send(Ok(Event::new("/repo/folder".into(), *kind)));
        }
        let event = inbox.take().remove(0).unwrap();
        assert_eq!((event.kind, event.moved), (kind, moved), "{kinds:?}");
    }
}

#[test]
fn an_observer_error_is_reported_once_and_later_events_keep_flowing() {
    let inbox = Inbox::default();
    inbox.send(Err(crate::error::Error::Observer {
        source: notify::Error::generic("fixture failure"),
    }));
    inbox.send(Ok(Event::new("/repo/later".into(), Kind::File)));
    let events = inbox.take();
    assert_eq!(events.iter().filter(|event| event.is_err()).count(), 1);
    assert_eq!(events.iter().filter(|event| event.is_ok()).count(), 1);
    assert!(inbox.take().is_empty());
    inbox.send(Ok(Event::new("/repo/next".into(), Kind::File)));
    assert_eq!(inbox.take().len(), 1);
}

#[test]
fn a_rejected_watch_forgets_only_the_entries_that_no_other_watch_reports() {
    let inbox = Inbox::default();
    for path in ["", "/file", "/kept", "/kept/file"] {
        inbox.send(Ok(Event::new(
            format!("/repo/linked{path}").into(),
            Kind::File,
        )));
    }
    let only = |path: &str| BTreeSet::from([PathBuf::from(path)]);
    inbox.forget(&only("/repo/linked"), &only("/repo/linked/kept"));
    let paths = inbox.take().into_iter().map(|event| event.unwrap().path);
    let left = [
        "/repo/linked",
        "/repo/linked/kept",
        "/repo/linked/kept/file",
    ];
    assert_eq!(paths.collect::<Vec<_>>(), left.map(PathBuf::from));
}
