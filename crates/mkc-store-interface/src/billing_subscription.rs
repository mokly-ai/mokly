//! Billing subscription and seat-item persistence boundaries.

use chrono::{DateTime, Utc};
use mkc_domain::ids::OrganizationId;
use mkc_domain::values::SeatKind;
use uuid::Uuid;

use crate::billing_state::SubscriptionStatus;
use crate::error::Result;

/// Latest provider subscription facts for one organization.
#[derive(Clone, Debug)]
pub struct BillingSubscription {
    /// Owning organization.
    pub organization_id: OrganizationId,
    /// Stable Stripe subscription identifier.
    pub provider_subscription_id: String,
    /// Metered subscription item most recently observed for this binding.
    pub overage_item: Option<BillingOverageItem>,
    /// Latest typed provider status.
    pub status: SubscriptionStatus,
    /// Period start shared by the subscription's items.
    pub current_period_start: Option<DateTime<Utc>>,
    /// Period end shared by the subscription's items.
    pub current_period_end: Option<DateTime<Utc>>,
    /// Most recently observed trial end, when Stripe supplies one.
    pub trial_end: Option<DateTime<Utc>>,
    /// Whether Stripe will cancel at the current period end.
    pub cancel_at_period_end: bool,
    /// Latest payment-failed fact, cleared by a paid invoice.
    pub payment_failed_at: Option<DateTime<Utc>>,
    /// Provider invoice event time used to reject stale payment reconciliation.
    pub payment_updated_at: Option<DateTime<Utc>>,
    /// Provider update time used to reject stale reconciliation.
    pub updated_at: DateTime<Utc>,
    /// Last time seat reconciliation examined this organization.
    pub seats_checked_at: Option<DateTime<Utc>>,
    /// Monotonic record version.
    pub version: i64,
}

/// Provider identities observed on the metered line of one subscription.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BillingOverageItem {
    /// Stable Stripe subscription-item identifier.
    pub id: String,
    /// Observed price ID. Older records may only have the item ID.
    pub price_id: Option<String>,
    /// Meter ID confirmed on the item's recurring metered price.
    pub meter_id: Option<String>,
    /// Earliest period boundary at which a classic item can move.
    pub move_after: Option<DateTime<Utc>>,
}

impl BillingOverageItem {
    /// Compare the provider identity without any locally scheduled move.
    pub fn same_identity(&self, other: &Self) -> bool {
        self.id == other.id && self.price_id == other.price_id && self.meter_id == other.meter_id
    }
}

/// One provider item for an organization's derived seat kind.
#[derive(Clone, Debug)]
pub struct BillingSubscriptionItem {
    /// Stable cloud record identifier.
    pub id: Uuid,
    /// Organization whose subscription owns this item.
    pub organization_id: OrganizationId,
    /// Derived seat category billed by the item.
    pub seat_kind: SeatKind,
    /// Stable Stripe subscription-item identifier.
    pub provider_item_id: String,
    /// Provider price identifier currently carried by this subscription item.
    pub price_id: String,
    /// Quantity most recently reported by Stripe.
    pub quantity: i32,
}

/// Queries for organization subscriptions and their seat items.
#[unimock::unimock(api = BillingSubscriptionsMock)]
pub trait BillingSubscriptions {
    /// Read the subscription owned by an organization.
    fn billing_subscription(
        &mut self,
        organization: OrganizationId,
    ) -> Result<Option<BillingSubscription>>;
    /// Read a subscription by its provider identifier.
    fn billing_subscription_by_provider_id(
        &mut self,
        provider_subscription_id: &str,
    ) -> Result<Option<BillingSubscription>>;
    /// List live subscriptions in stable reconciliation order.
    fn live_billing_subscriptions(&mut self, limit: i64) -> Result<Vec<BillingSubscription>>;
    /// Record when one organization's seat state was examined.
    fn mark_seats_checked(
        &mut self,
        organization: OrganizationId,
        checked_at: DateTime<Utc>,
    ) -> Result<()>;
    /// Save the subscription and confirm the end of any matching Stripe pool.
    /// A live period also ends each earlier Stripe pool of the workspace that
    /// runs past its start at that start, so that no pool counts the usage
    /// of a later subscription, such as one that replaced a deleted one.
    fn save_billing_subscription(&mut self, value: &BillingSubscription) -> Result<()>;
    /// Record the metered identity and move date on the same live revision.
    /// Return whether the revision was still current.
    fn record_billing_overage_item(
        &mut self,
        organization: OrganizationId,
        provider_subscription_id: &str,
        version: i64,
        item: Option<&BillingOverageItem>,
    ) -> Result<bool>;
    /// Delete an organization's subscription and its items.
    fn delete_billing_subscription(&mut self, organization: OrganizationId) -> Result<()>;
    /// List both possible seat items for an organization.
    fn billing_subscription_items(
        &mut self,
        organization: OrganizationId,
    ) -> Result<Vec<BillingSubscriptionItem>>;
    /// Insert or replace one subscription item.
    fn save_billing_subscription_item(&mut self, value: &BillingSubscriptionItem) -> Result<()>;
    /// Delete one subscription item.
    fn delete_billing_subscription_item(&mut self, id: Uuid) -> Result<()>;
}
