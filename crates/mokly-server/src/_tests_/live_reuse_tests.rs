//! Current live markers after a rebuild shares a render record.

use std::sync::{Arc, Mutex, mpsc};

use mokly_catalogue::diagnostic::{STORY_RENDER_FAILED, Warning, WarningSubject};
use mokly_graph::types::{RenderGeneration, RenderGenerationMock};
use mokly_model::axes::Viewport;
use mokly_model::fixed;
use mokly_model::public_index::True;
use mokly_model::public_metadata::ChangesStatus;
use unimock::{MockFn, matching};

use crate::backend::RenderState;
use crate::changes::ChangeToken;
use crate::comparison_support::history;
use crate::error::ServerError;
use crate::publication::{Publications, SharedPublication};
use crate::publication_support::ready;
use crate::snapshot::{RebuildInstall, Snapshot, SnapshotFactory};

use super::{ROUTE, live_generation, live_input, projector, saved_render_error};

fn published(generation: Arc<dyn RenderGeneration>) -> SharedPublication {
    let input = live_input(&generation, 1, None);
    assert!(input.documents.generated(ROUTE).unwrap().is_some());
    let initial = projector().create(generation, input).unwrap();
    let shared = SharedPublication::new(initial.clone());
    shared.completed(&initial, ROUTE).unwrap();
    shared
}

fn replacement(
    shared: &SharedPublication,
    previous: &Snapshot,
    generation: Arc<dyn RenderGeneration>,
) -> Arc<Snapshot> {
    let input = live_input(&generation, previous.index.revision + 1, Some(previous));
    let next = projector().replace(generation, input, previous).unwrap();
    assert!(Arc::ptr_eq(
        &next.documents.render_record(ROUTE).unwrap(),
        &previous.documents.render_record(ROUTE).unwrap(),
    ));
    assert_eq!(next.details["home"].views[0].usage, ready());
    assert!(matches!(
        next.install_rebuild(previous, shared),
        RebuildInstall::Installed,
    ));
    next
}

fn marker(snapshot: &Snapshot) -> Option<&True> {
    snapshot.index.screens[0]
        .fields()
        .visual
        .views
        .iter()
        .find(|view| view.viewport == Viewport::Mobile)
        .unwrap()
        .live
        .as_ref()
}

fn publish_changes(shared: &SharedPublication, current: &Snapshot) -> Arc<Snapshot> {
    assert!(
        shared
            .changes(
                current,
                ChangesStatus::Unavailable,
                None,
                &ChangeToken::default()
            )
            .unwrap()
    );
    let next = shared.current();
    assert_eq!(next.index.revision, current.index.revision + 1);
    next
}

#[test]
fn a_late_failed_render_cannot_withdraw_the_replacement_marker() {
    let (started, running) = mpsc::channel();
    let (release, released) = mpsc::channel();
    let released = Mutex::new(released);
    let old = live_generation(
        "Tour",
        "d",
        RenderGenerationMock::render
            .each_call(matching!("home/index.mobile.html"))
            .answers(&|_, _| Ok(history()))
            .once()
            .then()
            .answers_arc(Arc::new(move |_, _| {
                started.send(()).unwrap();
                released.lock().unwrap().recv().unwrap();
                Err(saved_render_error())
            }))
            .once(),
    );
    let shared = published(old);
    let previous = shared.current();
    let (publication, origin) = (&shared, &previous);
    let next = std::thread::scope(move |scope| {
        let render = scope.spawn(|| origin.documents.generated(ROUTE));
        running.recv().unwrap();
        let next = replacement(
            publication,
            origin,
            live_generation("Updated tour", "e", ()),
        );
        assert_eq!(marker(&next), Some(&True));
        release.send(()).unwrap();
        assert!(matches!(
            render.join().unwrap(),
            Err(ServerError::Render { .. }),
        ));
        next
    });
    shared.completed(&previous, ROUTE).unwrap();
    assert!(Arc::ptr_eq(&shared.current(), &next));
    assert_eq!(
        next.documents.render_state(ROUTE),
        Some(RenderState::Rendered)
    );

    assert_eq!(
        marker(&publish_changes(&shared, &next)),
        Some(&True),
        "the replaced failure must not change the current marker"
    );
}

#[test]
fn a_late_pass_cannot_restore_a_marker_withdrawn_by_the_current_render() {
    let shared = published(live_generation(
        "Tour",
        "d",
        RenderGenerationMock::render
            .some_call(matching!("home/index.mobile.html"))
            .answers(&|_, _| Ok(history()))
            .n_times(2),
    ));
    let previous = shared.current();
    let next = replacement(
        &shared,
        &previous,
        live_generation(
            "Updated tour",
            "e",
            RenderGenerationMock::render
                .some_call(matching!("home/index.mobile.html"))
                .answers(&|_, _| Err(saved_render_error())),
        ),
    );
    assert_eq!(marker(&next), Some(&True));
    assert!(matches!(
        next.documents.generated(ROUTE),
        Err(ServerError::Render { .. }),
    ));
    shared.completed(&next, ROUTE).unwrap();
    let withdrawn = shared.current();
    assert_eq!(marker(&withdrawn), None);

    assert!(previous.documents.generated(ROUTE).unwrap().is_some());
    shared.completed(&previous, ROUTE).unwrap();
    assert!(Arc::ptr_eq(&shared.current(), &withdrawn));
    assert_eq!(
        marker(&publish_changes(&shared, &withdrawn)),
        None,
        "the replaced pass must not restore the current marker"
    );
}

#[test]
fn a_reused_saved_story_error_stays_static() {
    let shared = published(live_generation(
        "Tour",
        "d",
        RenderGenerationMock::render
            .some_call(matching!("home/index.mobile.html"))
            .answers(&|_, _| {
                let mut artifact = history();
                Arc::get_mut(&mut artifact)
                    .unwrap()
                    .document
                    .as_mut()
                    .unwrap()
                    .warnings
                    .push(Warning {
                        code: STORY_RENDER_FAILED,
                        subject: WarningSubject::Route(ROUTE.into()),
                        message: fixed!("the saved story failed").into(),
                    });
                Ok(artifact)
            }),
    ));
    let previous = shared.current();
    assert_eq!(marker(&previous), None);
    let next = replacement(&shared, &previous, live_generation("Updated tour", "e", ()));
    assert_eq!(marker(&next), None);
    assert_eq!(marker(&publish_changes(&shared, &next)), None);
}
