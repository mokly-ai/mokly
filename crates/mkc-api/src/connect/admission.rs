//! Persistent fixed-window admission, committed before exchange policy runs.

use chrono::{DateTime, Duration, Utc};
use mkc_auth::runtime::hash;
use mkc_store_interface::rate_limit::RateLimit;
use mkc_store_interface::store::{Queries, run_transaction};

use super::error::{Error, ErrorResultExt, Result};
use super::service::ConnectService;

impl ConnectService {
    pub(super) fn admit(&self, peer: &str, now: DateTime<Utc>) -> Result<()> {
        let key = hash(&format!("connect-exchange:{peer}"));
        let mut update_window = |queries: &mut dyn Queries| {
            let old = queries
                .rate_limit(&key)
                .context("read connect admission window")?;
            let record = match &old {
                Some(record) if now < record.resets_at => {
                    if record.count >= 20 {
                        return Err(Error::RateLimited(
                            (record.resets_at - now).num_seconds().max(1),
                        ));
                    }
                    RateLimit {
                        count: record.count + 1,
                        ..record.clone()
                    }
                }
                _ => RateLimit {
                    key: key.clone(),
                    count: 1,
                    resets_at: now + Duration::seconds(60),
                },
            };
            if old.is_some() {
                queries
                    .save_rate_limit(&record)
                    .context("update connect admission window")
            } else {
                queries
                    .insert_rate_limit(&record)
                    .context("insert connect admission window")
            }
        };
        run_transaction(
            self.store.as_ref(),
            "run connect transaction",
            &mut update_window,
        )
    }
}
