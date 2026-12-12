//! The pull requests that Open pull request gives after GitHub refuses its
//! first create: the branch's open pull request, and a pull request into the
//! base of the start branch's merged pull request.

use std::sync::Arc;

use mkc_github_interface::pull_requests::{CreateRefusal, RefRepository};
use serde_json::json;

use super::pull_request_doubles::{Doubles, opened, pull};
use super::pull_request_press::{merged, pressed, refusal};
use super::support::{Reader, action};

#[tokio::test]
async fn open_pull_request_answers_the_branchs_open_pull_request_with_200_and_stores_it() {
    let doubles = Arc::new(Doubles::default());
    let Some(pressed) = pressed(&doubles).await else {
        return;
    };
    doubles.github(|_| refusal(CreateRefusal::Neither));
    doubles.lists(|query| Ok(vec![pull(6, &query.head, "main")]));

    let answer = pressed
        .fixture
        .response(action(Reader::Member, &pressed.press), 200)
        .await;

    let url = "https://github.com/mokly-ai/mokly/pull/6";
    assert_eq!(answer, json!({"number": 6, "state": "open", "url": url}));
    let calls = &pressed.calls;
    assert_eq!(doubles.calls(), [calls.create("main"), calls.open("main")]);
    assert_eq!(pressed.pull_request().await, answer);
}

#[tokio::test]
async fn open_pull_request_opens_into_the_base_of_the_start_branchs_merged_pull_request() {
    let doubles = Arc::new(Doubles::default());
    let Some(pressed) = pressed(&doubles).await else {
        return;
    };
    let open = opened(13);
    doubles.github(move |request| match request.base.as_str() {
        "main" => refusal(CreateRefusal::Base),
        _ => open(request),
    });
    doubles.lists(|_| {
        let mut fork = merged(20, "fork-base");
        fork.head.repo = Some(RefRepository { id: 99 });
        let mut deleted = merged(19, "deleted-head");
        deleted.head.repo = None;
        let mut elsewhere = merged(18, "other-base-repository");
        elsewhere.base.repo = Some(RefRepository { id: 98 });
        let mut closed = merged(15, "unmerged");
        closed.merged = false;
        Ok(vec![
            merged(9, "old"),
            fork,
            merged(12, "release"),
            deleted,
            closed,
            elsewhere,
        ])
    });

    let answer = pressed
        .fixture
        .response(action(Reader::Member, &pressed.press), 201)
        .await;

    let url = "https://github.com/mokly-ai/mokly/pull/13";
    assert_eq!(answer, json!({"number": 13, "state": "open", "url": url}));
    let calls = &pressed.calls;
    let readers = |call| ("ghu_fresh".to_owned(), "mokly-ai/mokly".to_owned(), call);
    assert_eq!(
        doubles.sent(),
        [
            readers(calls.create("main")),
            readers(calls.closed()),
            readers(calls.create("release"))
        ]
    );
    assert_eq!(pressed.pull_request().await, answer);
}
