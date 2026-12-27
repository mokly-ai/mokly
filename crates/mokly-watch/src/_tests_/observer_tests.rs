//! Inbox operations preserve the latest descriptor and report errors without stopping flow.

use std::collections::BTreeSet;
use std::path::PathBuf;

use crate::event::{Event, Kind};
use crate::observer::Inbox;

#[test]
fn burst_coalescing_retains_the_last_descriptor_and_every_other_path() {
    let inbox = Inbox::default();
    for kind in [Kind::File, Kind::Directory, Kind::Rename] {
        inbox.send(Ok(Event {
            path: "/repo/file".into(),
            kind,
        }));
    }
    inbox.send(Ok(Event {
        path: "/repo/second".into(),
        kind: Kind::File,
    }));
    let events = inbox.take();
    assert_eq!(events.len(), 2);
    assert_eq!(events[0].as_ref().unwrap().kind, Kind::Rename);
    assert!(inbox.take().is_empty());
}

#[test]
fn an_observer_error_is_reported_once_and_later_events_keep_flowing() {
    let inbox = Inbox::default();
    inbox.send(Err(crate::error::Error::Observer {
        source: notify::Error::generic("fixture failure"),
    }));
    inbox.send(Ok(Event {
        path: "/repo/later".into(),
        kind: Kind::File,
    }));
    let events = inbox.take();
    assert_eq!(events.iter().filter(|event| event.is_err()).count(), 1);
    assert_eq!(events.iter().filter(|event| event.is_ok()).count(), 1);
    assert!(inbox.take().is_empty());
    inbox.send(Ok(Event {
        path: "/repo/next".into(),
        kind: Kind::File,
    }));
    assert_eq!(inbox.take().len(), 1);
}

#[test]
fn a_dropped_watch_forgets_only_the_entries_of_its_own_directory() {
    let inbox = Inbox::default();
    for path in [
        "/repo/linked",
        "/repo/linked/file",
        "/repo/linked/kept/file",
    ] {
        inbox.send(Ok(Event {
            path: path.into(),
            kind: Kind::File,
        }));
    }
    inbox.forget(&BTreeSet::from(["/repo/linked".into()]));
    let paths = inbox.take().into_iter().map(|event| event.unwrap().path);
    let kept: [PathBuf; 2] = ["/repo/linked".into(), "/repo/linked/kept/file".into()];
    assert_eq!(paths.collect::<Vec<_>>(), kept);
}
