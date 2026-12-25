//! A rebuild reprojects when the predecessor refuses a view it planned to reuse.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use mokly_cli::grammar::Common;
use mokly_server::backend::DocumentsMock;
use mokly_server::evidence::Completion;
use mokly_server::publication::{PublicationWriter, Publications, SharedPublication};
use mokly_server::rebuilds::MemoryRebuilds;
use mokly_server::shutdown::FixedLifecycle;
use mokly_watch::event::Batch;
use unimock::{MockFn, Unimock, matching};

use super::{initial, preparation, warning_scopes};
use crate::serve_candidates::ManualCandidates;
use crate::serve_rebuild::ManualRebuilds;
use crate::serve_rebuild_action::Outcome;
use crate::serve_state::ServeStateFactoryMock;

const ROUTE: &str = "home/index.mobile.html";

#[test]
fn rebuild_reprojects_when_a_reused_view_is_refused_during_projection() {
    let refused = Arc::new(AtomicBool::new(false));
    let mut origin = initial();
    let snapshot = Arc::get_mut(&mut origin).unwrap();
    snapshot.completed.insert(ROUTE.into(), Completion::Ready);
    Arc::make_mut(&mut snapshot.generation).documents = Arc::new(Unimock::new(
        DocumentsMock::reused_usage_changed
            .each_call(matching!("home/index.mobile.html"))
            .answers_arc(Arc::new({
                let refused = refused.clone();
                move |_, _| refused.load(Ordering::SeqCst)
            })),
    ));
    let publications = Arc::new(SharedPublication::new(origin));
    let states = Unimock::new(
        ServeStateFactoryMock::replace
            .each_call(matching!(_, _, _, _))
            .answers_arc(Arc::new({
                let publications = publications.clone();
                move |_, _, revision, previous, _| {
                    let mut candidate = previous.at_revision(revision);
                    if revision == 2 {
                        let mut update = previous.at_revision(2);
                        Arc::make_mut(&mut update)
                            .completed
                            .insert(ROUTE.into(), Completion::Unavailable);
                        refused.store(true, Ordering::SeqCst);
                        assert!(publications.replace(update));
                    } else {
                        assert_eq!(previous.index.revision, 2);
                        Arc::make_mut(&mut candidate).completed.remove(ROUTE);
                    }
                    Ok(candidate)
                }
            })),
    );
    let (warnings, _terminal) = warning_scopes();
    let attempt = warnings.begin();
    let (preparation, _preparation_mocks) = preparation();
    let action = ManualRebuilds {
        activity: None,
        warnings,
        watching: None,
        candidates: Arc::new(ManualCandidates::new(Arc::new(FixedLifecycle))),
        preparation,
        states: Arc::new(states),
        publications: publications.clone(),
        writer: publications.clone(),
        reporter: Arc::new(Unimock::new(())),
        rebuilds: Arc::new(MemoryRebuilds::default()),
        cwd: "/repo".into(),
        options: Common::default(),
    };
    let outcome = action.rebuild(&Batch::default(), attempt);
    assert!(
        matches!(outcome, Outcome::Adopted(_)),
        "rebuild must adopt the fresh projection"
    );
    let installed = publications.current();
    assert_eq!(installed.index.revision, 3);
    assert!(!installed.completed.contains_key(ROUTE));
}
