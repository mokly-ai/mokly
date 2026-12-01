//! Sandbox progress, renewal, hand-off and takeover under the build lease fence.

use chrono::{DateTime, Duration, Utc};
use diesel::prelude::*;
use mkc_db::schema::build::builds;
use mkc_domain::ids::BuildId;
use mkc_store_interface::build::Build;
use mkc_store_interface::build_clock::BuildClock;
use mkc_store_interface::build_state::{BuildState, BuildStep};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

use super::row::Row;

impl PgQueries<'_> {
    pub(super) fn record_sandbox(
        &mut self,
        id: BuildId,
        lease: Uuid,
        provider_ref: &str,
        clock: &dyn BuildClock,
    ) -> Result<bool> {
        self.lock_lease_row(id)?;
        let at = clock.now();
        Ok(diesel::update(
            builds::table
                .find(id.0)
                .filter(builds::state.eq(BuildState::Running.as_str()))
                .filter(builds::lease_token.eq(lease))
                .filter(builds::lease_expires_at.gt(at)),
        )
        .set(builds::sandbox_provider_ref.eq(provider_ref))
        .execute(self.connection)
        .context("record fenced build sandbox")?
            == 1)
    }

    pub(super) fn renew_lease(
        &mut self,
        id: BuildId,
        lease: Uuid,
        clock: &dyn BuildClock,
        duration: Duration,
    ) -> Result<bool> {
        self.lock_lease_row(id)?;
        let at = clock.now();
        self.set_lease_expiry(id, lease, at, at + duration)
    }

    pub(super) fn release_lease(
        &mut self,
        id: BuildId,
        lease: Uuid,
        clock: &dyn BuildClock,
    ) -> Result<bool> {
        self.lock_lease_row(id)?;
        let at = clock.now();
        self.set_lease_expiry(id, lease, at, at)
    }

    pub(super) fn take_over_lease(
        &mut self,
        id: BuildId,
        expired_lease: Uuid,
        new_lease: Uuid,
        clock: &dyn BuildClock,
    ) -> Result<Option<Build>> {
        if new_lease == expired_lease {
            return Ok(None);
        }
        self.lock_lease_row(id)?;
        let at = clock.now();
        diesel::update(
            builds::table
                .find(id.0)
                .filter(builds::state.eq(BuildState::Running.as_str()))
                .filter(builds::lease_token.eq(expired_lease))
                .filter(builds::lease_expires_at.le(at))
                .filter(builds::step.eq(BuildStep::Publish.as_str()))
                .filter(builds::sandbox_provider_ref.is_not_null()),
        )
        .set((
            builds::lease_token.eq(new_lease),
            builds::lease_expires_at.eq(at + Duration::minutes(2)),
        ))
        .returning(Row::as_returning())
        .get_result(self.connection)
        .optional()
        .context("take over fenced publish lease")?
        .map(Row::dto)
        .transpose()
    }

    fn lock_lease_row(&mut self, id: BuildId) -> Result<()> {
        builds::table
            .find(id.0)
            .select(builds::id)
            .for_update()
            .first::<Uuid>(self.connection)
            .optional()
            .context("lock build before reading lease clock")?;
        Ok(())
    }

    fn set_lease_expiry(
        &mut self,
        id: BuildId,
        lease: Uuid,
        at: DateTime<Utc>,
        expiry: DateTime<Utc>,
    ) -> Result<bool> {
        Ok(diesel::update(
            builds::table
                .find(id.0)
                .filter(builds::state.eq(BuildState::Running.as_str()))
                .filter(builds::lease_token.eq(lease))
                .filter(builds::lease_expires_at.gt(at)),
        )
        .set(builds::lease_expires_at.eq(expiry))
        .execute(self.connection)
        .context("set expiry of a fenced live build lease")?
            == 1)
    }
}
