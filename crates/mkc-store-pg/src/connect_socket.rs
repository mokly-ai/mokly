//! Token reads, versioned socket ownership and status writes.

use std::net::SocketAddr;

use chrono::{DateTime, Utc};
use diesel::dsl::{And, Eq, Filter, Find, not, sql};
use diesel::prelude::*;
use diesel::sql_types::{self, Bool, Nullable, Text, Timestamptz};
use mkc_db::schema::connect::{connect_links, connect_replicas};
use mkc_store_interface::connect_link::{ServeSource, ServeState};
use mkc_store_interface::connect_socket::{
    ConnectSockets, FinalSocketStatus, LinkCheck, LinkRoute, SessionScreenRoute, SocketClaim,
    TokenLink,
};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::connect_replica::HEARTBEAT_UPSERT;
use crate::connect_sandbox::sandbox_ended;
use crate::queries::PgQueries;

diesel::define_sql_function! {
    /// Keep the ownership timestamp monotonic when the wall clock moves back.
    fn greatest(left: Timestamptz, right: Timestamptz) -> Timestamptz;
}

#[derive(QueryableByName)]
struct ClaimRow {
    #[diesel(sql_type = Timestamptz)]
    online_changed_at: DateTime<Utc>,
}

#[derive(QueryableByName)]
struct SessionRouteRow {
    #[diesel(sql_type = sql_types::Uuid)]
    link_id: Uuid,
    #[diesel(sql_type = Text)]
    address: String,
}

type ClaimedLink = Filter<
    Find<connect_links::table, Uuid>,
    And<Eq<connect_links::replica_id, Uuid>, Eq<connect_links::online_changed_at, DateTime<Utc>>>,
>;

fn claimed_link(claim: SocketClaim) -> ClaimedLink {
    connect_links::table.find(claim.link_id).filter(
        connect_links::replica_id
            .eq(claim.replica_id)
            .and(connect_links::online_changed_at.eq(claim.since)),
    )
}

#[derive(AsChangeset)]
#[diesel(table_name = connect_links, treat_none_as_null = true)]
struct ServeColumns<'a> {
    serve_state: &'static str,
    serve_source: Option<&'static str>,
    serve_version: Option<&'a str>,
    serve_retry_seconds: Option<i32>,
}

impl<'a> ServeColumns<'a> {
    fn from_state(serve: &'a ServeState) -> Result<Self> {
        let (state, source, version, retry) = match serve {
            ServeState::Starting => ("starting", None, None, None),
            ServeState::Ready { source, version } => {
                let source = match source {
                    ServeSource::Checkout => "checkout",
                    ServeSource::Bundled => "bundled",
                };
                ("ready", Some(source), Some(version.as_str()), None)
            }
            ServeState::Stopped { retry_in_seconds } => (
                "stopped",
                None,
                None,
                Some(i32::try_from(*retry_in_seconds).context("encode serve retry seconds")?),
            ),
        };
        Ok(Self {
            serve_state: state,
            serve_source: source,
            serve_version: version,
            serve_retry_seconds: retry,
        })
    }
}

impl ConnectSockets for PgQueries<'_> {
    fn find_connect_token(&mut self, token_hash: &str) -> Result<Option<TokenLink>> {
        let row = connect_links::table
            .filter(connect_links::token_hash.eq(token_hash))
            .select((
                connect_links::id,
                connect_links::sandbox_id,
                connect_links::project_id,
                connect_links::branch,
                connect_links::replaced_at.is_not_null(),
                connect_links::ended_at
                    .is_not_null()
                    .or(sql::<Bool>(sandbox_ended())),
            ))
            .first::<(Uuid, Uuid, Uuid, String, bool, bool)>(self.connection)
            .optional()
            .context("find connect link token")?;
        Ok(row.map(
            |(link_id, sandbox_id, project_id, branch, replaced, ended)| TokenLink {
                link_id,
                sandbox_id,
                project_id: project_id.into(),
                branch,
                replaced,
                ended,
            },
        ))
    }

    fn check_connect_link(&mut self, link_id: Uuid) -> Result<Option<LinkCheck>> {
        let row = connect_links::table
            .find(link_id)
            .select((
                connect_links::replica_id,
                connect_links::online_changed_at,
                connect_links::replaced_at.is_not_null(),
                connect_links::ended_at
                    .is_not_null()
                    .or(sql::<Bool>(sandbox_ended())),
            ))
            .first::<(Option<Uuid>, DateTime<Utc>, bool, bool)>(self.connection)
            .optional()
            .context("check connect link")?;
        Ok(row.map(
            |(replica_id, online_changed_at, replaced, ended)| LinkCheck {
                replica_id,
                online_changed_at,
                replaced,
                ended,
            },
        ))
    }

    fn find_connect_screen_route(&mut self, link_id: Uuid) -> Result<Option<LinkRoute>> {
        let row = connect_links::table
            .inner_join(connect_replicas::table)
            .filter(connect_links::id.eq(link_id))
            .filter(connect_links::online)
            .filter(connect_links::replaced_at.is_null())
            .filter(connect_links::ended_at.is_null())
            .filter(not(sql::<Bool>(sandbox_ended())))
            .select((connect_replicas::id, connect_replicas::address))
            .first::<(Uuid, Option<String>)>(self.connection)
            .optional()
            .context("find connect screen route")?;
        row.map(|(replica_id, address)| {
            let address = address
                .as_deref()
                .map(str::parse)
                .transpose()
                .context("decode connect replica address")?;
            Ok(LinkRoute {
                replica_id,
                address,
            })
        })
        .transpose()
    }

    fn find_session_screen_route(
        &mut self,
        branch: Uuid,
        stale_at_or_before: DateTime<Utc>,
    ) -> Result<Option<SessionScreenRoute>> {
        let row = diesel::sql_query(
            "SELECT link.id AS link_id, replica.address
             FROM agent_branch_sandboxes AS sandbox
             JOIN connect_links AS link
               ON link.sandbox_id = sandbox.id AND link.project_id = sandbox.project_id
             JOIN connect_replicas AS replica ON replica.id = link.replica_id
             WHERE sandbox.agent_branch_id = $1 AND sandbox.unpaused_at IS NOT NULL
               AND link.online AND link.replaced_at IS NULL AND link.ended_at IS NULL
               AND replica.heartbeat_at > $2 AND replica.address IS NOT NULL",
        )
        .bind::<sql_types::Uuid, _>(branch)
        .bind::<Timestamptz, _>(stale_at_or_before)
        .get_result::<SessionRouteRow>(self.connection)
        .optional()
        .context("find session screen route")?;
        row.map(|row| {
            Ok(SessionScreenRoute {
                link_id: row.link_id,
                address: row
                    .address
                    .parse()
                    .context("decode session replica address")?,
            })
        })
        .transpose()
    }

    /// Refresh the heartbeat and issue the claim in one autocommit statement.
    fn claim_connect_socket(
        &mut self,
        link_id: Uuid,
        replica_id: Uuid,
        address: SocketAddr,
        now: DateTime<Utc>,
    ) -> Result<Option<DateTime<Utc>>> {
        let row = diesel::sql_query("WITH replica AS (")
            .sql(HEARTBEAT_UPSERT)
            .sql(
                " RETURNING id)
                  UPDATE connect_links SET online = true, replica_id = replica.id,
                    online_changed_at = GREATEST($2, online_changed_at + INTERVAL '1 microsecond')
                  FROM replica
                  WHERE connect_links.id = $4 AND replaced_at IS NULL AND ended_at IS NULL
                    AND NOT ",
            )
            .sql(sandbox_ended())
            .sql(" RETURNING online_changed_at")
            .bind::<sql_types::Uuid, _>(replica_id)
            .bind::<Timestamptz, _>(now)
            .bind::<Text, _>(address.to_string())
            .bind::<sql_types::Uuid, _>(link_id)
            .get_result::<ClaimRow>(self.connection)
            .optional()
            .context("claim connect socket")?;
        Ok(row.map(|row| row.online_changed_at))
    }

    fn release_connect_socket(
        &mut self,
        claim: SocketClaim,
        now: DateTime<Utc>,
        status: &FinalSocketStatus,
    ) -> Result<bool> {
        let serve = status
            .serve
            .as_ref()
            .map(ServeColumns::from_state)
            .transpose()?;
        let branch = status
            .branch
            .as_ref()
            .map(|value| connect_links::checkout_branch.eq(value.as_deref()));
        let changed = diesel::update(claimed_link(claim))
            .set((
                connect_links::online.eq(false),
                connect_links::replica_id.eq(None::<Uuid>),
                connect_links::online_changed_at
                    .eq(greatest(now, connect_links::online_changed_at)),
                serve,
                branch,
            ))
            .execute(self.connection)
            .context("release connect socket")?;
        Ok(changed == 1)
    }

    fn record_connect_serve(&mut self, claim: SocketClaim, serve: &ServeState) -> Result<bool> {
        let changed = diesel::update(claimed_link(claim))
            .set(ServeColumns::from_state(serve)?)
            .execute(self.connection)
            .context("store connect serve state")?;
        Ok(changed == 1)
    }

    fn record_connect_branch(&mut self, claim: SocketClaim, branch: Option<&str>) -> Result<bool> {
        let changed = diesel::update(claimed_link(claim))
            .set(connect_links::checkout_branch.eq(branch))
            .execute(self.connection)
            .context("store connect checkout branch")?;
        Ok(changed == 1)
    }

    fn record_connect_goodbye(&mut self, link_id: Uuid, now: DateTime<Utc>) -> Result<()> {
        let first = sql::<Nullable<Timestamptz>>("COALESCE(goodbye_at, ")
            .bind::<Timestamptz, _>(now)
            .sql(")");
        diesel::update(connect_links::table.find(link_id))
            .set(connect_links::goodbye_at.eq(first))
            .execute(self.connection)
            .context("store connect goodbye")?;
        Ok(())
    }
}
