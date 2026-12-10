//! `build_errors`: wait for serve to settle and report the build state.

use std::time::Duration;

use mokly_model::build_state::{BuildStateV1, RebuildState};
use serde::Deserialize;
use serde_json::Value;
use tokio::time::{Instant, sleep_until, timeout_at};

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
    match build_error_answer::text(&state, settled) {
        Ok(text) => Ok(ToolOutput::text(text)),
        Err(source) => Err(ToolError::BuildErrorsEncode { source }),
    }
}

async fn wait(
    context: &Context,
    origin: &ServeOrigin,
    deadline: Instant,
) -> Result<(BuildStateV1, bool), ToolError> {
    let mut quiet = None;
    let mut last = None;
    while Instant::now() < deadline {
        let Ok(read) = timeout_at(deadline, context.build_state(origin)).await else {
            break;
        };
        let observed = Instant::now();
        match read {
            Ok(state) => {
                quiet = quiet_since(&state, observed, quiet);
                if observed < deadline && quiet.is_some_and(|(_, since)| observed - since >= QUIET)
                {
                    return Ok((state, true));
                }
                last = Some(state);
            }
            Err(ToolError::Serve {
                source: ServeError::BuildStateStatus { status: 503 },
            }) => {
                quiet = None;
            }
            Err(error) => return Err(error),
        }
        sleep_until((observed + READ_INTERVAL).min(deadline)).await;
    }
    match last {
        Some(state) => Ok((state, false)),
        None => Err(ToolError::BuildStateNotReady),
    }
}

/// The newest rebuild number and the first read of its current quiet period.
fn quiet_since(
    state: &BuildStateV1,
    observed: Instant,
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
        _ => Some((number, observed)),
    }
}

#[cfg(test)]
#[path = "_tests_/build_errors_tests.rs"]
mod build_errors_tests;

#[cfg(test)]
#[path = "_tests_/build_error_answers_tests.rs"]
mod build_error_answers_tests;
