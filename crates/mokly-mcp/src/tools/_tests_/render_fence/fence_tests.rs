//! `render_entry` reads the index again after each picture. When serve has
//! other render inputs then, or the read fails, the tool takes the picture
//! again from the newer index within its limit of 120 seconds. A load that
//! serve answered with an error status is never the view.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::sync::atomic::{AtomicU8, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::json;
use tokio::sync::{Notify, mpsc};
use tokio::time::{Instant, sleep, timeout};
use unimock::{MockFn, Unimock, matching};

use crate::browser::{BrowserCaptureMock, PictureRequest, PictureSlot};
use crate::tools::support::{no_build_state, text, tools};
use crate::tools::{ToolName, ToolOutput, Tools};

use super::support::{Log, Read, browser, in_turn, live, picture, pictured, pictures, serve};

const RENDER: ToolName = ToolName::RenderEntry;

#[tokio::test]
async fn a_rebuild_that_completes_while_a_picture_waits_gives_the_picture_of_the_rebuild() {
    let log = Log::default();
    let published = Arc::new(Mutex::new(live(1, 3, 1)));
    let release = Arc::new(Notify::new());
    let (starts, mut started) = mpsc::unbounded_channel();
    let tools = {
        let published = published.clone();
        tools(
            serve(move || *published.lock().unwrap(), &log, no_build_state()),
            browser(
                vec![Some("first"), Some("second")],
                &log,
                Some((release.clone(), starts)),
            ),
        )
    };
    let call = tokio::spawn(tools.call(RENDER, json!({"path": "shop/cart"})));
    started.recv().await.unwrap();
    // The rebuild completes while the picture waits: serve publishes a new
    // render generation at revision 4.
    *published.lock().unwrap() = live(1, 4, 2);
    log.lock().unwrap().push("rebuild".into());
    release.notify_one();
    assert_eq!(call.await.unwrap(), pictured("second", 4));
    assert_eq!(
        *log.lock().unwrap(),
        [
            "index 3", "document", "picture", "rebuild", "index 4", "document", "picture",
            "index 4"
        ]
    );
}

#[tokio::test]
async fn a_picture_is_taken_again_only_when_serve_has_other_render_inputs_after_it() {
    let before = live(1, 3, 1);
    let without = |revision| Read::Index {
        run: 1,
        revision,
        generation: None,
    };
    for (case, reads, answer, taken) in [
        (
            "a rebuild",
            vec![before, live(1, 4, 2)],
            pictured("second", 4),
            2,
        ),
        (
            "a restart of serve",
            vec![before, live(2, 1, 1)],
            pictured("second", 1),
            2,
        ),
        (
            "a read that fails",
            vec![before, Read::Refused, before],
            pictured("second", 3),
            2,
        ),
        (
            "a Changes state",
            vec![before, live(1, 4, 1)],
            pictured("first", 3),
            1,
        ),
        (
            "an index without a generation",
            vec![without(3), without(4)],
            pictured("second", 4),
            2,
        ),
    ] {
        let log = Log::default();
        let tools = tools(
            serve(in_turn(reads), &log, no_build_state()),
            browser(vec![Some("first"), Some("second")], &log, None),
        );
        let output = tools.call(RENDER, json!({"path": "shop/cart"})).await;
        assert_eq!(output, answer, "{case}");
        assert_eq!(pictures(&log), taken, "{case}");
    }
}

#[tokio::test]
async fn a_load_that_serve_answered_with_an_error_status_is_never_the_view() {
    let before = live(1, 3, 1);
    let log = Log::default();
    let kept = tools(
        serve(in_turn(vec![before]), &log, ()),
        browser(vec![None], &log, None),
    );
    assert_eq!(
        text(&kept, RENDER, json!({"path": "shop/cart"})).await,
        (
            "Serve has no document for shop/cart now. The catalogue changed while the picture was made. Try again.".into(),
            true
        )
    );
    // A rebuild during the load gives the picture of the rebuild.
    let log = Log::default();
    let rebuilt = tools(
        serve(in_turn(vec![before, live(1, 4, 2)]), &log, no_build_state()),
        browser(vec![None, Some("second")], &log, None),
    );
    let output = rebuilt.call(RENDER, json!({"path": "shop/cart"})).await;
    assert_eq!(output, pictured("second", 4));
}

#[tokio::test(start_paused = true)]
async fn the_pictures_of_a_serve_that_publishes_at_each_read_end_at_120_seconds() {
    let generation = AtomicU8::new(0);
    let next = move || {
        let generation = generation.fetch_add(1, Ordering::SeqCst) + 1;
        live(1, generation.into(), generation)
    };
    let log = Log::default();
    let capture = {
        let log = log.clone();
        Unimock::new(
            BrowserCaptureMock::capture
                .each_call(matching!(_, _))
                .answers_arc(Arc::new(move |_, _: PictureRequest, slot: PictureSlot| {
                    log.lock().unwrap().push("picture".into());
                    Box::pin(async move {
                        let _slot = slot;
                        sleep(Duration::from_secs(50)).await;
                        Ok(picture("first"))
                    })
                })),
        )
    };
    let tools = tools(serve(next, &log, ()), capture);
    let start = Instant::now();
    let call = tools.call(RENDER, json!({"path": "shop/cart"}));
    let output = timeout(Duration::from_secs(1000), call)
        .await
        .expect("the pictures did not end at their limit");
    assert_eq!(
        output,
        ToolOutput::error("The browser did not finish the picture in 120 seconds.".into())
    );
    assert_eq!(start.elapsed(), Duration::from_secs(120));
    assert_eq!(pictures(&log), 3);
}
