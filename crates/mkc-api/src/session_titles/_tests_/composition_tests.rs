//! The title key setting chooses the title model, and one log line at start says when every
//! title is the first line of the first message.

use std::sync::Arc;
use std::time::Duration;

use mkc_config::settings::EnvironmentMock;
use mkc_config::title_key::{TitleKey, read_title_key};
use mkc_title_model::anthropic::TitleModelFactoryMock;
use mkc_title_model::model::{self, Answer, TitleModelMock};
use serde_json::{Value, json};
use unimock::{MockFn, Unimock, matching};

use crate::session_titles::composition::title_model;

use super::logs::logged;

const KEY: &str = "sk-ant-api03-title-test-key";

const FALLBACK: &str = "session titles use the first line of the first message";

fn set_key() -> TitleKey {
    read_title_key(&Unimock::new(
        EnvironmentMock::get
            .some_call(matching!("MKC_TITLE_KEY"))
            .returns(Some(KEY.to_owned())),
    ))
}

/// The answer of the chosen model to one call, or none when no model was chosen, and the log
/// events of the choice.
fn choose(key: TitleKey, models: Unimock) -> (Option<Answer>, Vec<Value>) {
    let (model, events) = logged(|| title_model(&key, &models));
    let answer = model.map(|model| model.title("Fix the login page").unwrap());
    (answer, events)
}

#[test]
fn without_a_usable_title_key_every_title_is_the_first_line_and_the_start_log_says_so() {
    assert_eq!(
        choose(TitleKey::Off, Unimock::new(())),
        (
            None,
            vec![json!({"level": "INFO", "fields": {
                "message": format!("{FALLBACK}: MKC_TITLE_KEY is not set"),
            }})]
        )
    );
    assert_eq!(
        choose(TitleKey::Invalid, Unimock::new(())),
        (
            None,
            vec![json!({"level": "WARN", "fields": {
                "message": format!(
                    "{FALLBACK}: MKC_TITLE_KEY is not 1 to 4096 visible ASCII characters"
                ),
            }})]
        )
    );
    let failing = Unimock::new(
        TitleModelFactoryMock::build
            .next_call(matching!(_, _, _))
            .answers(&|_, _, _, _| Err(model::Error::Timeout)),
    );
    assert_eq!(
        choose(set_key(), failing),
        (
            None,
            vec![json!({"level": "WARN", "fields": {
                "message": format!("{FALLBACK}: the title model did not start"),
                "error": "[mkc-title-model/model] timeout",
            }})]
        )
    );
}

#[test]
fn a_title_key_builds_the_anthropic_model_with_a_twenty_second_try() {
    let models = Unimock::new(
        TitleModelFactoryMock::build
            .next_call(matching!(_, _, _))
            .answers(&|_, origin, key, limit| {
                assert_eq!(origin, "https://api.anthropic.com");
                assert_eq!(key, KEY);
                assert_eq!(limit, Duration::from_secs(20));
                Ok(Arc::new(Unimock::new(
                    TitleModelMock::title
                        .next_call(matching!("Fix the login page"))
                        .returns(Ok(Answer::Title("Fix login page".into()))),
                )))
            }),
    );
    assert_eq!(
        choose(set_key(), models),
        (Some(Answer::Title("Fix login page".into())), vec![])
    );
}
