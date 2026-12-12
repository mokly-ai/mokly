//! Diesel queries for link insertion, replacement and the current link state.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::connect::connect_links;
use mkc_store_interface::connect_link::{
    ConnectLink, ConnectLinks, ConnectPlatform, LinkState, ServeSource, ServeState,
};
use mkc_store_interface::error::{Error, ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

#[derive(Insertable)]
#[diesel(table_name = connect_links)]
struct NewLink<'a> {
    id: Uuid,
    sandbox_id: Uuid,
    project_id: Uuid,
    branch: &'a str,
    token_hash: &'a str,
    link_version: i32,
    mokly_version: &'a str,
    platform: &'static str,
    machine_label: &'a str,
    checkout_id: &'a str,
    head_sha: &'a str,
    created_at: DateTime<Utc>,
    online_changed_at: DateTime<Utc>,
    checkout_branch: Option<&'a str>,
}

#[derive(Queryable, Selectable)]
#[diesel(table_name = connect_links)]
struct StateRow {
    id: Uuid,
    created_at: DateTime<Utc>,
    online: bool,
    replica_id: Option<Uuid>,
    online_changed_at: DateTime<Utc>,
    serve_state: Option<String>,
    serve_source: Option<String>,
    serve_version: Option<String>,
    serve_retry_seconds: Option<i32>,
    checkout_branch: Option<String>,
    goodbye_at: Option<DateTime<Utc>>,
    ended_at: Option<DateTime<Utc>>,
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-store-pg/connect_link] invalid stored serve state")]
struct InvalidServeState;

impl StateRow {
    fn state(self) -> Result<LinkState> {
        Ok(LinkState {
            link_id: self.id,
            created_at: self.created_at,
            online: self.online,
            replica_id: self.replica_id,
            online_changed_at: self.online_changed_at,
            serve: serve_state(
                self.serve_state.as_deref(),
                self.serve_source.as_deref(),
                self.serve_version,
                self.serve_retry_seconds,
            )?,
            checkout_branch: self.checkout_branch,
            goodbye_at: self.goodbye_at,
            ended_at: self.ended_at,
        })
    }
}

pub(crate) fn serve_state(
    state: Option<&str>,
    source: Option<&str>,
    version: Option<String>,
    retry_in_seconds: Option<i32>,
) -> Result<Option<ServeState>> {
    let state = match (state, source, version, retry_in_seconds) {
        (None, None, None, None) => return Ok(None),
        (Some("starting"), None, None, None) => ServeState::Starting,
        (Some("ready"), Some(source), Some(version), None) => ServeState::Ready {
            source: match source {
                "checkout" => ServeSource::Checkout,
                "bundled" => ServeSource::Bundled,
                _ => return Err(Error::internal(InvalidServeState)),
            },
            version,
        },
        (Some("stopped"), None, None, Some(retry)) => ServeState::Stopped {
            retry_in_seconds: u32::try_from(retry).context("decode serve retry seconds")?,
        },
        _ => return Err(Error::internal(InvalidServeState)),
    };
    Ok(Some(state))
}

impl ConnectLinks for PgQueries<'_> {
    fn insert_connect_link(&mut self, value: &ConnectLink) -> Result<()> {
        let platform = match value.platform {
            ConnectPlatform::Linux => "linux",
            ConnectPlatform::Macos => "macos",
        };
        diesel::insert_into(connect_links::table)
            .values(NewLink {
                id: value.id,
                sandbox_id: value.sandbox_id,
                project_id: value.project_id.0,
                branch: &value.branch,
                token_hash: &value.token_hash,
                link_version: value.link_version,
                mokly_version: &value.mokly_version,
                platform,
                machine_label: &value.machine_label,
                checkout_id: &value.checkout_id,
                head_sha: &value.head_sha,
                created_at: value.created_at,
                online_changed_at: value.created_at,
                checkout_branch: value.checkout_branch.as_deref(),
            })
            .execute(self.connection)
            .context("insert connect link")?;
        Ok(())
    }

    fn replace_connect_link(&mut self, sandbox_id: Uuid, now: DateTime<Utc>) -> Result<bool> {
        let changed = diesel::update(
            connect_links::table
                .filter(connect_links::sandbox_id.eq(sandbox_id))
                .filter(connect_links::replaced_at.is_null()),
        )
        .set(connect_links::replaced_at.eq(now))
        .execute(self.connection)
        .context("replace connect link")?;
        Ok(changed == 1)
    }

    fn connect_link_state(&mut self, sandbox_id: Uuid) -> Result<Option<LinkState>> {
        connect_links::table
            .filter(connect_links::sandbox_id.eq(sandbox_id))
            .filter(connect_links::replaced_at.is_null())
            .select(StateRow::as_select())
            .first(self.connection)
            .optional()
            .context("read current connect link")?
            .map(StateRow::state)
            .transpose()
    }
}
