//! `build_errors`: wait for serve to settle and report the build state.

use std::time::Duration;

use mokly_model::build_state::{BuildStateV1, RebuildState};
use serde::Deserialize;
use serde_json::Value;
use tokio::time::{Instant, sleep_until};

use crate::serve::{ServeError, ServeOrigin};

use super::build_error_answer;
use super::errors::ToolError;
use super::output::ToolOutput;
use super::schema::ToolName;
use super::set::{self, Context};

const LIMIT: Duration = Duration::from_secs(60);
const READ_INTERVAL: Duration = Duration::from_millis(250);
const QUIET: Duration = Duration::from_secs(1);

#[derive(Deserialize)]
#[serde(deny_unknown_fields, expecting = "an object")]
struct BuildErrorsInput {}

/// Read the state until it has been settled for a second or the call reaches
/// its limit. Encode the last state as one JSON text.
pub(super) async fn run(context: &Context, arguments: Value) -> Result<ToolOutput, ToolError> {
    let deadline = Instant::now() + LIMIT;
    let _: BuildErrorsInput = set::arguments(ToolName::BuildErrors, arguments)?;
    let origin = context.origin()?;
    let (state, settled) = wait(context, origin, deadline).await?;
    match build_error_answer::text(state, settled) {
        Ok(text) => Ok(ToolOutput::text(text)),
        Err(source) => Err(ToolError::BuildErrorsEncode { source }),
    }
}

async fn wait(
    context: &Context,
    origin: &ServeOrigin,
    deadline: Instant,
) -> Result<(BuildStateV1, bool), ToolError> {
    let mut last = None;
    let settled = tokio::select! {
        biased;
        () = sleep_until(deadline) => None,
        result = read_until_settled(context, origin, &mut last) => Some(result?),
    };
    match (settled, last) {
        (Some(state), _) => Ok((state, true)),
        (None, Some(state)) => Ok((state, false)),
        (None, None) => Err(ToolError::BuildStateNotReady),
    }
}

async fn read_until_settled(
    context: &Context,
    origin: &ServeOrigin,
    last: &mut Option<BuildStateV1>,
) -> Result<BuildStateV1, ToolError> {
    let mut quiet = None;
    loop {
        let started = Instant::now();
        let read = context.build_state(origin).await;
        let received = Instant::now();
        match read {
            Ok(state) => {
                quiet = quiet_since(&state, received, quiet);
                if quiet.is_some_and(|(_, since)| started >= since + QUIET) {
                    return Ok(state);
                }
                *last = Some(state);
            }
            Err(ToolError::Serve {
                source: ServeError::BuildStateStatus { status: 503 },
            }) => {
                quiet = None;
            }
            Err(error) => return Err(error),
        }
        sleep_until(received + READ_INTERVAL).await;
    }
}

/// The newest rebuild number and the arrival of its first settled reply.
fn quiet_since(
    state: &BuildStateV1,
    received: Instant,
    previous: Option<(Option<u64>, Instant)>,
) -> Option<(Option<u64>, Instant)> {
    if !state.pending_views.is_empty()
        || state.rebuild.is_some_and(|rebuild| {
            matches!(rebuild.state, RebuildState::Waiting | RebuildState::Running)
        })
    {
        return None;
    }
    let number = state.rebuild.map(|rebuild| rebuild.number);
    match previous {
        Some((previous_number, since)) if previous_number == number => Some((number, since)),
        _ => Some((number, received)),
    }
}

#[cfg(test)]
#[path = "_tests_/build_errors_tests.rs"]
mod build_errors_tests;

#[cfg(test)]
#[path = "_tests_/build_read_timing_tests.rs"]
mod build_read_timing_tests;

#[cfg(test)]
#[path = "_tests_/build_error_answers_tests.rs"]
mod build_error_answers_tests;

#[cfg(test)]
#[path = "_tests_/build_answer_size_tests.rs"]
mod build_answer_size_tests;
