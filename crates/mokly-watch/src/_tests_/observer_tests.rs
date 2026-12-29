//! Inbox operations preserve the latest descriptor and report errors without stopping flow.

use std::collections::BTreeSet;
use std::path::PathBuf;

use crate::event::{Event, Kind, Source};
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

/// A change that needs no recovery is enough, and so is one that needs no limit.
#[test]
fn two_changes_of_a_path_keep_the_stronger_source() {
    use Source::{Inferred, Named, Recovered, Replayed};
    let order = [Recovered, Inferred, Named, Replayed];
    for (weak, first) in order.iter().enumerate() {
        for (strong, second) in order.iter().enumerate() {
            let inbox = Inbox::default();
            for source in [first, second] {
                let mut event = Event::new("/repo/folder".into(), Kind::Directory);
                event.source = *source;
                inbox.send(Ok(event));
            }
            let event = inbox.take().remove(0).unwrap();
            assert_eq!(
                event.source,
                order[weak.max(strong)],
                "{first:?} {second:?}"
            );
        }
    }
}

/// Such a later change starts nothing by itself, and a real move must stay one.
#[test]
fn a_move_that_the_caller_infers_never_marks_a_later_change() {
    use Kind::{Directory, Membership, Metadata, Modify, Rename};
    let path = PathBuf::from("/repo/folder");
    let inferred = Event::inferred(path.clone());
    for kind in [Modify, Metadata, Directory, Membership, Rename] {
        let inbox = Inbox::default();
        let later = Event::new(path.clone(), kind);
        inbox.send(Ok(inferred.clone()));
        inbox.send(Ok(later.clone()));
        let kept = if matches!(kind, Modify | Metadata) {
            &inferred
        } else {
            &later
        };
        assert_eq!(inbox.take().remove(0).unwrap(), *kept, "{kind:?}");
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
