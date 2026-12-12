//! The title job: give the oldest session that waits for a title its title, once.

use std::sync::Arc;

use chrono::{DateTime, TimeDelta, Utc};
use mkc_auth::runtime::Runtime;
use mkc_store_interface::store::{Callback, Store};
use mkc_title_model::model::TitleModel;
use mkc_title_model::text::fallback_title;
use thiserror::Error;
use uuid::Uuid;

use crate::error::{ApiError, ApiErrorResultExt, Result};

use super::tries::{Ending, Sleeper, ask};

/// How long a claim holds a session for one worker. It outlasts the three tries and their
/// waits, so that only one replica calls the model for a session.
const CLAIM: TimeDelta = TimeDelta::minutes(2);

/// The log message of each session whose title is the fallback after a model call.
const FALLBACK: &str = "session title uses the first line of the first message";

#[derive(Debug, Error)]
#[error("[mkc-api/session_titles/worker] session {0} has no first message with text")]
struct NoFirstMessage(Uuid);

/// One run of the title job.
#[cfg_attr(test, unimock::unimock(api = TitleWorkerMock))]
pub(crate) trait TitleWorker: Send + Sync {
    /// Title the oldest session that waits for a title. False when no session waits. After a
    /// failure, the claim of the session ends on its own, and a later run tries it again.
    fn run_once(&self) -> Result<bool>;
}

/// The title job of one API replica.
pub(crate) struct TitleJob {
    pub(crate) store: Arc<dyn Store>,
    pub(crate) runtime: Arc<dyn Runtime>,
    /// The title model, or none when no title key is set. Every title is then the fallback.
    pub(crate) model: Option<Arc<dyn TitleModel>>,
    pub(crate) sleeper: Arc<dyn Sleeper>,
}

impl TitleWorker for TitleJob {
    fn run_once(&self) -> Result<bool> {
        let now = self.runtime.now();
        let until = now
            .checked_add_signed(CLAIM)
            .unwrap_or(DateTime::<Utc>::MAX_UTC);
        let mut claimed = None;
        self.store
            .transaction(&mut Callback(&mut |queries| {
                claimed = queries.claim_agent_session_title(now, until)?;
                Ok(())
            }))
            .context("claim a session for its title")?;
        let Some(session) = claimed else {
            return Ok(false);
        };
        let mut first = None;
        self.store
            .read(&mut Callback(&mut |queries| {
                first = queries.agent_session_first_message(session)?;
                Ok(())
            }))
            .context("read the first message of a session")?;
        let Some(title) = first.and_then(|message| self.title(session, &message)) else {
            return Err(ApiError::internal(NoFirstMessage(session)));
        };
        self.store
            .transaction(&mut Callback(&mut |queries| {
                queries.set_agent_session_title(session, &title)?;
                Ok(())
            }))
            .context("store the title of a session")?;
        Ok(true)
    }
}

impl TitleJob {
    /// The model's title, or the fallback after a refusal, after the last failed try, or with
    /// no model. None only for a first message with no line of text.
    fn title(&self, session: Uuid, message: &str) -> Option<String> {
        let Some(model) = &self.model else {
            return fallback_title(message);
        };
        match ask(model.as_ref(), self.sleeper.as_ref(), message) {
            Ending::Title(title) => return Some(title),
            Ending::Refusal(category) => tracing::warn!(
                session_id = %session,
                cause = "refusal",
                category = category.as_deref().unwrap_or("none"),
                "{FALLBACK}"
            ),
            Ending::Failed(error) => {
                tracing::warn!(session_id = %session, cause = %error, "{FALLBACK}")
            }
        }
        fallback_title(message)
    }
}
