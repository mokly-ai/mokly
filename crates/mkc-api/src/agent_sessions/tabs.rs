//! Hide and show a session's tab for the reader of the request only.

use chrono::{DateTime, Utc};
use mkc_domain::ids::UserId;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::error::{ApiErrorResultExt, Result};
use crate::payload::Reply;

use super::reads::session;
use super::service::ProjectMember;

impl ProjectMember<'_> {
    pub(super) fn hide(
        &self,
        queries: &mut dyn Queries,
        reader: UserId,
        id: Uuid,
        at: DateTime<Utc>,
    ) -> Result<Reply> {
        session(queries, self.project().id, id, at)?;
        queries
            .hide_agent_session_tab(reader, id, at)
            .context("hide agent session tab")?;
        Ok(Reply::empty())
    }

    pub(super) fn show(
        &self,
        queries: &mut dyn Queries,
        reader: UserId,
        id: Uuid,
    ) -> Result<Reply> {
        session(queries, self.project().id, id, self.runtime.now())?;
        queries
            .show_agent_session_tab(reader, id)
            .context("show agent session tab")?;
        Ok(Reply::empty())
    }
}
