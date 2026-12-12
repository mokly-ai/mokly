//! The tries, waits, fallback and warnings of the title job, with a mocked store, model and
//! sleeper. The sleeper of a case with waits records each wait and never blocks. A case with no
//! wait gets a sleeper with no mock, so that a wait fails it.

use std::collections::VecDeque;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use chrono::{DateTime, Utc};
use mkc_auth::runtime::RuntimeMock;
use mkc_store_interface::agent_sessions::AgentSessionsMock;
use mkc_store_interface::store::{StoreMock, Transaction};
use mkc_title_model::model::{self, Answer, TitleModel, TitleModelMock};
use serde_json::{Value, json};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::session_titles::tries::SleeperMock;
use crate::session_titles::worker::{TitleJob, TitleWorker};

use super::logs::logged;

const SESSION: Uuid = Uuid::from_u128(7);
const MESSAGE: &str = "  Fix the   login page\nwith the details of the bug";
const FALLBACK: &str = "Fix the login page";

fn time(text: &str) -> DateTime<Utc> {
    text.parse().unwrap()
}

fn runtime() -> Unimock {
    Unimock::new(
        RuntimeMock::now
            .some_call(matching!())
            .returns(time("2026-12-08T19:00:00Z")),
    )
}

/// A model that gives `answers` in order, one for each try at the first message. A try past
/// them times out, so that each extra try shows as an extra wait.
fn model(answers: Vec<model::Result<Answer>>) -> Unimock {
    let answers = Mutex::new(VecDeque::from(answers));
    Unimock::new(
        TitleModelMock::title
            .each_call(matching!((message) if *message == MESSAGE))
            .answers_arc(Arc::new(move |_, _| {
                let next = answers.lock().unwrap().pop_front();
                next.unwrap_or(Err(model::Error::Timeout))
            })),
    )
}

/// A sleeper that records each wait in `waits` and never blocks.
fn recording_sleeper(waits: Arc<Mutex<Vec<Duration>>>) -> Unimock {
    Unimock::new(
        SleeperMock::sleep
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, duration| {
                waits.lock().unwrap().push(duration);
            })),
    )
}

fn status(status: u16, retry_after: Option<u64>) -> model::Result<Answer> {
    Err(model::Error::Status {
        status,
        retry_after,
    })
}

fn warning(fields: Value) -> Value {
    let mut expected = json!({
        "message": "session title uses the first line of the first message",
        "session_id": SESSION.to_string(),
    });
    expected
        .as_object_mut()
        .unwrap()
        .extend(fields.as_object().unwrap().clone());
    json!({"level": "WARN", "fields": expected})
}

/// Run the job once for one waiting session, and return the titles that it wrote and its log
/// events. The job waits through a clone of `sleeper`, so that `sleeper` checks its calls when
/// the caller drops it, after the caller's assertions.
fn run_once(model: Option<Unimock>, sleeper: &Unimock) -> (Vec<(Uuid, String)>, Vec<Value>) {
    let written = Arc::new(Mutex::new(Vec::new()));
    let recorded = written.clone();
    let queries = Unimock::new((
        AgentSessionsMock::claim_agent_session_title
            .next_call(matching!(_, _))
            .answers(&|_, now, until| {
                assert_eq!(now, time("2026-12-08T19:00:00Z"));
                assert_eq!(until, time("2026-12-08T19:02:00Z"));
                Ok(Some(SESSION))
            }),
        AgentSessionsMock::agent_session_first_message
            .next_call(matching!((id) if *id == SESSION))
            .returns(Ok(Some(MESSAGE.to_owned()))),
        AgentSessionsMock::set_agent_session_title
            .next_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, id, title| {
                recorded.lock().unwrap().push((id, title.to_owned()));
                Ok(true)
            })),
    ));
    let (writes, reads) = (queries.clone(), queries.clone());
    let store = Unimock::new((
        StoreMock::transaction
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, work: &mut dyn Transaction| {
                work.run(&mut writes.clone()).map(|_| ())
            })),
        StoreMock::read
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, work: &mut dyn Transaction| {
                work.run(&mut reads.clone()).map(|_| ())
            })),
    ));
    let job = TitleJob {
        store: Arc::new(store),
        runtime: Arc::new(runtime()),
        model: model.map(|model| Arc::new(model) as Arc<dyn TitleModel>),
        sleeper: Arc::new(sleeper.clone()),
    };
    let (ran, events) = logged(|| job.run_once().unwrap());
    assert!(ran);
    let titles = written.lock().unwrap().clone();
    (titles, events)
}

#[test]
fn the_title_job_tries_three_times_then_writes_the_first_line() {
    for (case, answers, waits, title, events) in [
        (
            "an answer",
            Some(vec![Ok(Answer::Title("Fix login page".into()))]),
            vec![],
            "Fix login page",
            vec![],
        ),
        (
            "two failures, then an answer",
            Some(vec![
                Err(model::Error::Timeout),
                status(529, None),
                Ok(Answer::Title("Fix login page".into())),
            ]),
            vec![1, 2],
            "Fix login page",
            vec![],
        ),
        (
            "the waits that the failed answers ask for",
            Some(vec![
                status(429, Some(30)),
                status(503, Some(3)),
                Err(model::Error::Empty),
            ]),
            vec![10, 3],
            FALLBACK,
            vec![warning(
                json!({"cause": "[mkc-title-model/model] empty answer"}),
            )],
        ),
        (
            "a failure that no later try survives",
            Some(vec![status(401, None)]),
            vec![],
            FALLBACK,
            vec![warning(
                json!({"cause": "[mkc-title-model/model] HTTP 401"}),
            )],
        ),
        (
            "a refusal",
            Some(vec![Ok(Answer::Refusal(Some("cyber".into())))]),
            vec![],
            FALLBACK,
            vec![warning(json!({"cause": "refusal", "category": "cyber"}))],
        ),
        ("no title key", None, vec![], FALLBACK, vec![]),
    ] {
        let waits: Vec<Duration> = waits.into_iter().map(Duration::from_secs).collect();
        let slept = Arc::new(Mutex::new(Vec::new()));
        let sleeper = if waits.is_empty() {
            Unimock::new(())
        } else {
            recording_sleeper(slept.clone())
        };
        let (written, logged) = run_once(answers.map(model), &sleeper);
        assert_eq!(written, [(SESSION, title.to_owned())], "{case}");
        assert_eq!(*slept.lock().unwrap(), waits, "{case}");
        assert_eq!(logged, events, "{case}");
    }
}

#[test]
fn a_run_with_no_waiting_session_calls_no_model() {
    let queries = Unimock::new(
        AgentSessionsMock::claim_agent_session_title
            .next_call(matching!(_, _))
            .returns(Ok(None)),
    );
    let store = Unimock::new(
        StoreMock::transaction
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, work: &mut dyn Transaction| {
                work.run(&mut queries.clone()).map(|_| ())
            })),
    );
    let job = TitleJob {
        store: Arc::new(store),
        runtime: Arc::new(runtime()),
        model: Some(Arc::new(Unimock::new(()))),
        sleeper: Arc::new(Unimock::new(())),
    };
    assert!(!job.run_once().unwrap());
}
