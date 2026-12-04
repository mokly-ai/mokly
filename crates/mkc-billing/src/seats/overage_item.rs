//! Adopt or add the metered item after licensed seat reconciliation.

use mkc_billing_interface::objects::{SubscriptionItem, SubscriptionStatus};
use mkc_store_interface::billing_subscription::BillingSubscription;
use mkc_store_interface::store::Callback;

use crate::error::{ErrorResultExt, Result};
use crate::overage_price::{VerifiedOveragePrice, is_metered_item};

use super::worker::DatabaseSeatReconciler;

impl DatabaseSeatReconciler {
    /// Add the startup-verified metered line to the reconciliation pass.
    pub fn with_overage(mut self, overage: Option<VerifiedOveragePrice>) -> Self {
        self.overage = overage;
        self
    }

    pub(super) fn reconcile_overage_item(
        &self,
        stored: &BillingSubscription,
        price: &VerifiedOveragePrice,
    ) -> Result<()> {
        if stored.overage_item_id.is_some()
            || (stored.cancel_at_period_end
                && stored
                    .current_period_end
                    .is_some_and(|end| end <= self.runtime.now()))
        {
            return Ok(());
        }
        let subscription = &stored.provider_subscription_id;
        let current = match self.provider.retrieve_subscription(subscription) {
            Ok(value) => value,
            Err(error) => {
                tracing::warn!(organization_id = %stored.organization_id, error = %error, "failed to read subscription for agent overage");
                return Ok(());
            }
        };
        if current.id != *subscription || !is_live(current.status) {
            return Ok(());
        }
        let item = if let Some(item) = current
            .items
            .data
            .iter()
            .find(|item| item.price.id == price.price_id || is_metered_item(item))
        {
            item.id.clone()
        } else if current.items.has_more == Some(false) {
            match self.add_overage_item(stored, price) {
                Some(item) => item.id,
                None => return Ok(()),
            }
        } else {
            return Ok(());
        };
        self.store
            .transaction(&mut Callback(&mut |queries| {
                queries.record_billing_overage_item(stored.organization_id, subscription, &item)
            }))
            .context("record agent overage subscription item")
    }

    fn add_overage_item(
        &self,
        stored: &BillingSubscription,
        price: &VerifiedOveragePrice,
    ) -> Option<SubscriptionItem> {
        let subscription = &stored.provider_subscription_id;
        let key = format!("agent-overage-item:{subscription}:{}", price.price_id);
        match self
            .provider
            .create_metered_subscription_item(subscription, &price.price_id, &key)
        {
            Ok(item) if item.price.id == price.price_id && !item.id.is_empty() => Some(item),
            Ok(_) => {
                tracing::warn!(organization_id = %stored.organization_id, "Stripe returned an unexpected agent overage item");
                None
            }
            Err(error) => {
                tracing::warn!(organization_id = %stored.organization_id, error = %error, "failed to add subscription agent overage item");
                None
            }
        }
    }
}

fn is_live(status: SubscriptionStatus) -> bool {
    matches!(
        status,
        SubscriptionStatus::Trialing | SubscriptionStatus::Active | SubscriptionStatus::PastDue
    )
}
