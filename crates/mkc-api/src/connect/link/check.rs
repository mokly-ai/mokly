//! Periodic ownership and sandbox lifecycle checks for an open socket.

use chrono::{DateTime, Utc};
use futures_util::future::BoxFuture;
use mkc_store_interface::connect_socket::LinkCheck;
use mkc_store_interface::error::Result;
use mokly_link::host::{HostClose, HostLink};
use mokly_link::socket::LinkEnd;
use tokio::time::{self, Instant, MissedTickBehavior};
use uuid::Uuid;

use super::State;

pub(super) fn replaced() -> HostClose {
    HostClose::Replaced("replaced by a newer exchange".into())
}

pub(super) fn verdict(
    read: Result<Option<LinkCheck>>,
    replica: Uuid,
    since: Option<DateTime<Utc>>,
) -> Option<HostClose> {
    match read {
        Err(_) => None,
        Ok(None) => Some(HostClose::Ended("project deleted".into())),
        Ok(Some(row)) if row.ended => Some(HostClose::Ended("sandbox ended".into())),
        Ok(Some(row)) if row.replaced => Some(replaced()),
        Ok(Some(row))
            if row.replica_id != Some(replica) || Some(row.online_changed_at) != since =>
        {
            Some(HostClose::ShuttingDown)
        }
        Ok(Some(_)) => None,
    }
}

impl State {
    pub(super) async fn check(&self, link_id: Uuid) -> Result<Option<LinkCheck>> {
        let result = self
            .query("check connect link", move |records| records.check(link_id))
            .await;
        if let Err(error) = &result {
            tracing::warn!(%link_id, ?error, "connect link check failed");
        }
        result
    }

    pub(super) async fn watch(
        &self,
        link_id: Uuid,
        link: &dyn HostLink,
        mut ended: BoxFuture<'static, LinkEnd>,
        since: DateTime<Utc>,
    ) -> LinkEnd {
        let mut checks = time::interval_at(Instant::now() + self.timings.check, self.timings.check);
        checks.set_missed_tick_behavior(MissedTickBehavior::Delay);
        let check_until_close = async {
            loop {
                checks.tick().await;
                if let Some(close) =
                    verdict(self.check(link_id).await, self.replica_id, Some(since))
                {
                    link.close(close);
                    return;
                }
            }
        };
        tokio::select! {
            biased;
            end = &mut ended => end,
            () = check_until_close => ended.await,
        }
    }
}

#[cfg(test)]
#[path = "_tests_/check_tests.rs"]
mod tests;
