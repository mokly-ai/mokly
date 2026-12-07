//! Backfill period dates and the metered item after licensed seat reconciliation.

use chrono::{DateTime, Utc};
use mkc_billing_interface::objects::{Subscription, SubscriptionItem, SubscriptionStatus};
use mkc_billing_interface::subscription::BillingMode;
use mkc_store_interface::billing_subscription::{BillingOverageItem, BillingSubscription};
use mkc_store_interface::store::Callback;

use crate::error::{ErrorResultExt, Result};
use crate::overage_price::{
    OverageVerification, VerifiedOveragePrice, is_metered_item, metered_item_identity,
    resolve_metered_item,
};
use crate::subscription_period::SubscriptionPeriod;

use super::worker::DatabaseSeatReconciler;

impl DatabaseSeatReconciler {
    /// Add the startup-verified metered line to the reconciliation pass.
    pub fn with_overage(mut self, overage: Option<VerifiedOveragePrice>) -> Self {
        self.overage = overage;
        self
    }

    /// Use the shared overage verification state for live subscription repair.
    pub fn with_overage_verification(mut self, overage: OverageVerification) -> Self {
        self.shared_overage = Some(overage);
        self.overage = None;
        self
    }

    pub(super) fn current_overage(&self) -> Option<VerifiedOveragePrice> {
        self.shared_overage
            .as_ref()
            .and_then(OverageVerification::current)
            .or_else(|| self.overage.clone())
    }

    pub(super) fn reconcile_provider_details(&self, stored: &BillingSubscription) -> Result<()> {
        let needs_period = stored.current_period_start.is_none();
        let current_overage = self.current_overage();
        let overage = current_overage.as_ref().filter(|price| {
            (needs_period
                || stored
                    .overage_item
                    .as_ref()
                    .is_none_or(|item| !price.matches_item(item)))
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
        let matching = resolve_metered_item(
            &current.items.data,
            Some(price),
            stored.overage_item.as_ref(),
        );
        if let Some(item) = matching {
            return self.reconcile_existing_item(stored, current, price, item);
        }
        if current.items.has_more == Some(false) {
            if stored.overage_item.is_some() {
                self.record_overage_item(stored, None)?;
            } else if let Some(item) = self.add_overage_item(stored, price) {
                self.record_overage_item(stored, Some(&item))?;
            }
        }
        Ok(())
    }

    fn reconcile_existing_item(
        &self,
        stored: &BillingSubscription,
        current: &Subscription,
        price: &VerifiedOveragePrice,
        item: &SubscriptionItem,
    ) -> Result<()> {
        let mut observed = metered_item_identity(item);
        let needs_move = !price.matches_item(&observed) && !observed.id.is_empty();
        let flexible = current
            .billing_mode
            .as_ref()
            .is_some_and(|mode| mode.mode == BillingMode::Flexible);
        let ready = needs_move
            && (flexible || move_at_renewal(stored, item, &mut observed, self.runtime.now()));
        if !ready && stored.overage_item.as_ref() == Some(&observed) {
            return Ok(());
        }
        if self.record_overage_item(stored, Some(&observed))? && ready {
            let start = item.current_period_start.unwrap_or(item.current_period_end);
            let key = format!(
                "agent-overage-price:{}:{}:{}:{start}",
                item.id, item.price.id, price.price_id
            );
            if let Err(error) =
                self.provider
                    .replace_metered_item_price(&item.id, &price.price_id, &key)
            {
                tracing::warn!(organization_id = %stored.organization_id, error = %error, "failed to move agent overage item");
            }
        }
        Ok(())
    }

    fn record_overage_item(
        &self,
        stored: &BillingSubscription,
        item: Option<&BillingOverageItem>,
    ) -> Result<bool> {
        let mut saved = false;
        self.store
            .transaction(&mut Callback(&mut |queries| {
                saved = queries.record_billing_overage_item(
                    stored.organization_id,
                    &stored.provider_subscription_id,
                    stored.version,
                    item,
                )?;
                Ok(())
            }))
            .context("record agent overage subscription item")?;
        Ok(saved)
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
            .filter(|item| price.matches_item(item))
    }
}

fn move_at_renewal(
    stored: &BillingSubscription,
    item: &SubscriptionItem,
    observed: &mut BillingOverageItem,
    now: DateTime<Utc>,
) -> bool {
    let start = item
        .current_period_start
        .and_then(|value| DateTime::from_timestamp(value, 0));
    observed.move_after = stored
        .overage_item
        .as_ref()
        .filter(|previous| previous.same_identity(observed))
        .and_then(|previous| previous.move_after)
        .or_else(|| {
            stored
                .current_period_end
                .filter(|end| start.is_some_and(|start| start >= *end))
        })
        .or_else(|| DateTime::from_timestamp(item.current_period_end, 0));
    observed
        .move_after
        .is_some_and(|end| now >= end && start.is_some_and(|start| start >= end))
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
