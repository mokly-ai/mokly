//! Backfill period dates and the metered item after licensed seat reconciliation.

use chrono::{DateTime, Utc};
use mkc_billing_interface::objects::{Subscription, SubscriptionStatus};
use mkc_store_interface::billing_subscription::{BillingOverageItem, BillingSubscription};
use mkc_store_interface::store::Callback;

use crate::error::{ErrorResultExt, Result};
use crate::overage_price::{VerifiedOveragePrice, is_metered_item, metered_item_identity};
use crate::subscription_period::SubscriptionPeriod;

use super::worker::DatabaseSeatReconciler;

impl DatabaseSeatReconciler {
    /// Add the startup-verified metered line to the reconciliation pass.
    pub fn with_overage(mut self, overage: Option<VerifiedOveragePrice>) -> Self {
        self.overage = overage;
        self
    }

    pub(super) fn reconcile_provider_details(&self, stored: &BillingSubscription) -> Result<()> {
        let needs_period = stored.current_period_start.is_none();
        let overage = self.overage.as_ref().filter(|_| {
            stored
                .overage_item
                .as_ref()
                .is_none_or(|item| item.price_id.is_none() || item.meter_id.is_none())
                && !(stored.cancel_at_period_end
                    && stored
                        .current_period_end
                        .is_some_and(|end| end <= self.runtime.now()))
        });
        if !needs_period && overage.is_none() {
            return Ok(());
        }
        let Some(current) = self.read_live_subscription(stored) else {
            return Ok(());
        };
        if needs_period && let Some((start, end)) = period_dates(&current) {
            self.backfill_period(stored, start, end)?;
        }
        if let Some(price) = overage {
            self.reconcile_overage_item(stored, &current, price)?;
        }
        Ok(())
    }

    fn read_live_subscription(&self, stored: &BillingSubscription) -> Option<Subscription> {
        let subscription = &stored.provider_subscription_id;
        match self.provider.retrieve_subscription(subscription) {
            Ok(current) if current.id == *subscription && is_live(current.status) => Some(current),
            Ok(_) => None,
            Err(error) => {
                tracing::warn!(organization_id = %stored.organization_id, error = %error, "failed to read subscription details");
                None
            }
        }
    }

    fn backfill_period(
        &self,
        stored: &BillingSubscription,
        start: DateTime<Utc>,
        end: DateTime<Utc>,
    ) -> Result<()> {
        self.store
            .transaction(&mut Callback(&mut |queries| {
                let Some(mut binding) = queries.billing_subscription(stored.organization_id)?
                else {
                    return Ok(());
                };
                if binding.provider_subscription_id != stored.provider_subscription_id
                    || binding.version != stored.version
                    || !binding.status.is_live()
                    || binding.current_period_start.is_some()
                    || binding
                        .current_period_end
                        .is_some_and(|previous| previous > end)
                {
                    return Ok(());
                }
                binding.current_period_start = Some(start);
                binding.current_period_end = Some(end);
                queries.save_billing_subscription(&binding)
            }))
            .context("backfill subscription period dates")
    }

    fn reconcile_overage_item(
        &self,
        stored: &BillingSubscription,
        current: &Subscription,
        price: &VerifiedOveragePrice,
    ) -> Result<()> {
        let item = if let Some(item) = current
            .items
            .data
            .iter()
            .find(|item| item.price.id == price.price_id || is_metered_item(item))
        {
            metered_item_identity(item)
        } else if current.items.has_more == Some(false) {
            match self.add_overage_item(stored, price) {
                Some(item) => item,
                None => return Ok(()),
            }
        } else {
            return Ok(());
        };
        if item.id.is_empty() || item.price_id.is_none() || item.meter_id.is_none() {
            return Ok(());
        }
        self.store
            .transaction(&mut Callback(&mut |queries| {
                queries.record_billing_overage_item(
                    stored.organization_id,
                    &current.id,
                    stored.version,
                    &item,
                )
            }))
            .context("record agent overage subscription item")
    }

    fn add_overage_item(
        &self,
        stored: &BillingSubscription,
        price: &VerifiedOveragePrice,
    ) -> Option<BillingOverageItem> {
        let subscription = &stored.provider_subscription_id;
        let key = format!("agent-overage-item:{subscription}:{}", price.price_id);
        let id = match self.provider.create_metered_subscription_item(
            subscription,
            &price.price_id,
            &key,
        ) {
            Ok(item) if item.price.id == price.price_id && !item.id.is_empty() => item.id,
            Ok(_) => {
                tracing::warn!(organization_id = %stored.organization_id, "Stripe returned an unexpected agent overage item");
                return None;
            }
            Err(error) => {
                tracing::warn!(organization_id = %stored.organization_id, error = %error, "failed to add subscription agent overage item");
                return None;
            }
        };
        self.read_live_subscription(stored)?
            .items
            .data
            .iter()
            .find(|item| item.id == id && item.price.id == price.price_id)
            .map(metered_item_identity)
    }
}

fn period_dates(subscription: &Subscription) -> Option<(DateTime<Utc>, DateTime<Utc>)> {
    if subscription.items.has_more != Some(false) {
        return None;
    }
    let mut period = SubscriptionPeriod::default();
    for item in subscription
        .items
        .data
        .iter()
        .filter(|item| !is_metered_item(item))
    {
        period.observe(item)?;
    }
    period.start.zip(period.end)
}

fn is_live(status: SubscriptionStatus) -> bool {
    matches!(
        status,
        SubscriptionStatus::Trialing | SubscriptionStatus::Active | SubscriptionStatus::PastDue
    )
}
