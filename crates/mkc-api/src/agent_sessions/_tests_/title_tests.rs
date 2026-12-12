//! Each start wakes the title worker, and one run of the worker gives the session its title.

use std::sync::Arc;

use futures_util::FutureExt;
use mkc_config::settings::EnvironmentMock;
use mkc_config::title_key::read_title_key;
use mkc_title_model::anthropic::TitleModelFactoryMock;
use mkc_title_model::model::{Answer, TitleModelMock};
use serde_json::Value;
use unimock::{MockFn, Unimock, matching};

use super::settings::TitleSetup;
use super::support::{Fixture, PROJECT, Reader, get, one};

const FIRST: &str = "  Fix the   login page\nwith the details of the bug";
const SECOND: &str = "Add a sign out link\n";

/// A title key, and a model that names each first message of the test.
fn model_answers() -> TitleSetup {
    TitleSetup {
        key: read_title_key(&Unimock::new(
            EnvironmentMock::get
                .some_call(matching!("MKC_TITLE_KEY"))
                .returns(Some("sk-ant-api03-title-test-key".to_owned())),
        )),
        models: Arc::new(Unimock::new(
            TitleModelFactoryMock::build
                .some_call(matching!(_, _, _))
                .answers(&|_, _, _, _| {
                    Ok(Arc::new(Unimock::new((
                        TitleModelMock::title
                            .some_call(matching!((message) if *message == FIRST))
                            .returns(Ok(Answer::Title("Fix login page".into()))),
                        TitleModelMock::title
                            .some_call(matching!((message) if *message == SECOND))
                            .returns(Ok(Answer::Title("Add sign out link".into()))),
                    ))))
                }),
        )),
    }
}

async fn title(fixture: &Fixture, session: &Value) -> Value {
    fixture
        .response(get(Some(Reader::Owner), &one(PROJECT, session)), 200)
        .await["title"]
        .clone()
}

#[tokio::test]
async fn each_start_gets_its_title_after_one_run_of_the_title_worker() {
    for (case, setup, [first_title, second_title]) in [
        (
            "model answer",
            model_answers(),
            ["Fix login page", "Add sign out link"],
        ),
        (
            "no title key",
            TitleSetup::off(),
            ["Fix the login page", "Add a sign out link"],
        ),
    ] {
        let Some(fixture) = Fixture::with_titles(setup) else {
            return;
        };
        let job = fixture.titles.clone();
        assert_eq!(job.wake.notified().now_or_never(), None, "{case}");
        let first = fixture
            .create_branch(PROJECT, Reader::Owner, "feat/review", FIRST)
            .await["session"]
            .clone();
        assert_eq!(first["title"], Value::Null, "{case}");
        assert_eq!(
            job.wake.notified().now_or_never(),
            Some(()),
            "{case}: the branch start wakes the worker"
        );
        assert!(job.worker.run_once().unwrap(), "{case}");
        assert_eq!(title(&fixture, &first).await, first_title, "{case}");
        let second = fixture.add_session(Reader::Owner, &first, SECOND).await;
        assert_eq!(
            job.wake.notified().now_or_never(),
            Some(()),
            "{case}: the session start wakes the worker"
        );
        assert!(job.worker.run_once().unwrap(), "{case}");
        assert_eq!(title(&fixture, &second).await, second_title, "{case}");
        assert!(!job.worker.run_once().unwrap(), "{case}: no session waits");
    }
}
