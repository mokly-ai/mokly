//! Heartbeat, sweeping and bounded shutdown for a listener.

use chrono::{DateTime, TimeDelta, Utc};
use mokly_link::host::HostClose;
use tokio::time::{self, MissedTickBehavior};

use super::State;

impl State {
    pub(super) async fn maintain(&self) {
        let mut ticks = time::interval(self.timings.heartbeat);
        ticks.set_missed_tick_behavior(MissedTickBehavior::Delay);
        loop {
            ticks.tick().await;
            self.maintenance_tick().await;
        }
    }

    async fn maintenance_tick(&self) {
        let replica_id = self.replica_id;
        let Some(&address) = self.address.get() else {
            tracing::error!(%replica_id, "connect internal listener has no bound address");
            return;
        };
        let now = self.runtime.now();
        let stale = TimeDelta::from_std(self.timings.stale_after)
            .ok()
            .and_then(|delta| now.checked_sub_signed(delta))
            .unwrap_or(DateTime::<Utc>::MIN_UTC);
        if let Err(error) = self
            .query("write replica heartbeat", move |records| {
                records.heartbeat(replica_id, address, now)
            })
            .await
        {
            tracing::error!(%replica_id, ?error, "connect replica heartbeat failed");
        }
        match self
            .query("sweep stale links", move |records| {
                records.sweep_stale(stale, now)
            })
            .await
        {
            Ok(links) if !links.is_empty() => {
                tracing::info!(count = links.len(), "connect links marked offline")
            }
            Ok(_) => {}
            Err(error) => tracing::error!(?error, "connect stale sweep failed"),
        }
        match self
            .query("end sandbox links", move |records| records.end_ended(now))
            .await
        {
            Ok(links) if !links.is_empty() => {
                tracing::info!(count = links.len(), "connect links ended")
            }
            Ok(_) => {}
            Err(error) => tracing::error!(?error, "connect sandbox sweep failed"),
        }
    }

    pub(super) async fn shut_down(&self) {
        let links = self.registry.stop();
        self.stopping.cancel();
        for link in links {
            link.close(HostClose::ShuttingDown);
        }
        self.tasks.close();
        if time::timeout(self.timings.shutdown, self.tasks.wait())
            .await
            .is_err()
        {
            tracing::warn!(
                remaining = self.tasks.len(),
                "connect shutdown reached its deadline"
            );
        }
    }
}

#[cfg(test)]
#[path = "_tests_/maintenance_tests.rs"]
mod tests;
