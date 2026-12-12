//! Billing subscription and seat-item upserts and lookups.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_usage::agent_pool_periods;
use mkc_db::schema::billing::{billing_subscription_items, billing_subscriptions};
use mkc_domain::ids::OrganizationId;
use mkc_store_interface::agent_usage::AgentUsageQueries;
use mkc_store_interface::billing_subscription::{
    BillingOverageItem, BillingSubscription, BillingSubscriptionItem, BillingSubscriptions,
};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::billing_rows::item::Row as ItemRow;
use crate::billing_rows::subscription::Row as SubscriptionRow;
use crate::queries::PgQueries;

impl BillingSubscriptions for PgQueries<'_> {
    fn billing_subscription(
        &mut self,
        organization: OrganizationId,
    ) -> Result<Option<BillingSubscription>> {
        billing_subscriptions::table
            .find(organization.0)
            .select(SubscriptionRow::as_select())
            .first(self.connection)
            .optional()
            .context("read billing subscription")?
            .map(SubscriptionRow::dto)
            .transpose()
    }

    fn billing_subscription_by_provider_id(
        &mut self,
        provider_subscription_id: &str,
    ) -> Result<Option<BillingSubscription>> {
        billing_subscriptions::table
            .filter(billing_subscriptions::provider_subscription_id.eq(provider_subscription_id))
            .select(SubscriptionRow::as_select())
            .first(self.connection)
            .optional()
            .context("read billing subscription by provider id")?
            .map(SubscriptionRow::dto)
            .transpose()
    }

    fn live_billing_subscriptions(&mut self, limit: i64) -> Result<Vec<BillingSubscription>> {
        billing_subscriptions::table
            .filter(billing_subscriptions::status.eq_any(["trialing", "active", "past_due"]))
            .order((
                billing_subscriptions::seats_checked_at.asc().nulls_first(),
                billing_subscriptions::organization_id.asc(),
            ))
            .limit(limit.clamp(1, 1_000))
            .select(SubscriptionRow::as_select())
            .load(self.connection)
            .context("list live billing subscriptions")?
            .into_iter()
            .map(SubscriptionRow::dto)
            .collect()
    }

    fn mark_seats_checked(
        &mut self,
        organization: OrganizationId,
        checked_at: DateTime<Utc>,
    ) -> Result<()> {
        diesel::update(billing_subscriptions::table.find(organization.0))
            .set(billing_subscriptions::seats_checked_at.eq(checked_at))
            .execute(self.connection)
            .context("mark billing subscription seats checked")?;
        Ok(())
    }

    fn save_billing_subscription(&mut self, value: &BillingSubscription) -> Result<()> {
        let period = value
            .current_period_start
            .zip(value.current_period_end)
            .filter(|(start, end)| value.status.is_live() && start < end);
        if period.is_some() {
            self.lock_agent_billing(value.organization_id)?;
        }
        let row = SubscriptionRow::record(value);
        diesel::insert_into(billing_subscriptions::table)
            .values(&row)
            .on_conflict(billing_subscriptions::organization_id)
            .do_update()
            .set(&row)
            .execute(self.connection)
            .context("save billing subscription")?;
        if let Some((start, end)) = period {
            diesel::update(
                agent_pool_periods::table
                    .find((value.organization_id.0, start))
                    .filter(agent_pool_periods::stripe_period)
                    .filter(agent_pool_periods::period_end.ne(end)),
            )
            .set(agent_pool_periods::period_end.eq(end))
            .execute(self.connection)
            .context("confirm Stripe pool period end")?;
            diesel::update(
                agent_pool_periods::table
                    .filter(agent_pool_periods::organization_id.eq(value.organization_id.0))
                    .filter(agent_pool_periods::stripe_period)
                    .filter(agent_pool_periods::period_start.lt(start))
                    .filter(agent_pool_periods::period_end.gt(start)),
            )
            .set(agent_pool_periods::period_end.eq(start))
            .execute(self.connection)
            .context("end earlier Stripe pool periods")?;
        }
        Ok(())
    }

    fn record_billing_overage_item(
        &mut self,
        organization: OrganizationId,
        provider_subscription_id: &str,
        version: i64,
        item: Option<&BillingOverageItem>,
    ) -> Result<bool> {
        diesel::update(
            billing_subscriptions::table
                .find(organization.0)
                .filter(
                    billing_subscriptions::provider_subscription_id.eq(provider_subscription_id),
                )
                .filter(billing_subscriptions::version.eq(version))
                .filter(billing_subscriptions::status.eq_any(["trialing", "active", "past_due"])),
        )
        .set((
            billing_subscriptions::overage_item_id.eq(item.map(|value| value.id.as_str())),
            billing_subscriptions::overage_item_price_id
                .eq(item.and_then(|value| value.price_id.as_deref())),
            billing_subscriptions::overage_item_meter_id
                .eq(item.and_then(|value| value.meter_id.as_deref())),
            billing_subscriptions::overage_move_after.eq(item.and_then(|value| value.move_after)),
            billing_subscriptions::version.eq(billing_subscriptions::version + 1),
        ))
        .execute(self.connection)
        .context("record subscription overage item")
        .map(|count| count == 1)
    }

    fn delete_billing_subscription(&mut self, organization: OrganizationId) -> Result<()> {
        diesel::delete(billing_subscriptions::table.find(organization.0))
            .execute(self.connection)
            .context("delete billing subscription")?;
        Ok(())
    }

    fn billing_subscription_items(
        &mut self,
        organization: OrganizationId,
    ) -> Result<Vec<BillingSubscriptionItem>> {
        billing_subscription_items::table
            .filter(billing_subscription_items::organization_id.eq(organization.0))
            .order(billing_subscription_items::seat_kind.asc())
            .select(ItemRow::as_select())
            .load(self.connection)
            .context("list billing subscription items")?
            .into_iter()
            .map(ItemRow::dto)
            .collect()
    }

    fn save_billing_subscription_item(&mut self, value: &BillingSubscriptionItem) -> Result<()> {
        let row = ItemRow::record(value);
        diesel::insert_into(billing_subscription_items::table)
            .values(&row)
            .on_conflict((
                billing_subscription_items::organization_id,
                billing_subscription_items::seat_kind,
            ))
            .do_update()
            .set(&row)
            .execute(self.connection)
            .context("save billing subscription item")?;
        Ok(())
    }

    fn delete_billing_subscription_item(&mut self, id: Uuid) -> Result<()> {
        diesel::delete(billing_subscription_items::table.find(id))
            .execute(self.connection)
            .context("delete billing subscription item")?;
        Ok(())
    }
}
