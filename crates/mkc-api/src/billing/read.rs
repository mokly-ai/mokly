//! Authorized billing projection from persisted state and verified prices.

use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::{Role, SeatKind};
use mkc_store_interface::store::Queries;

use crate::api_transaction;
use crate::error::{ApiError, Result};

use super::service::{DatabaseBillingService, Permission, authorize};
use super::views::{Billing, SeatUsage, Subscription};

impl DatabaseBillingService {
    pub(super) fn read_billing(&self, actor: UserId, workspace: OrganizationId) -> Result<Billing> {
        let now = self.runtime.now();
        api_transaction::run(
            self.store.as_ref(),
            false,
            "read workspace billing",
            |queries| {
                let role = billing_role(queries, actor, workspace)?;
                authorize(role, Permission::Read)?;
                let workspace_record =
                    queries.organization(workspace)?.ok_or(ApiError::NotFound)?;
                let counts = queries.seat_counts(workspace)?;
                let subscription = queries.billing_subscription(workspace)?;
                let checkout_available = self.prices.checkout_available()
                    && !subscription
                        .as_ref()
                        .is_some_and(|value| value.status.is_live());
                Ok(Billing {
                    plan: workspace_record.plan,
                    seats: vec![
                        SeatUsage {
                            kind: SeatKind::Editor,
                            in_use: counts.editors,
                            unit_amount_cents: self
                                .prices
                                .editor
                                .as_ref()
                                .map(|price| price.catalogue.unit_amount_cents),
                        },
                        SeatUsage {
                            kind: SeatKind::Collaborator,
                            in_use: counts.collaborators,
                            unit_amount_cents: self
                                .prices
                                .collaborator
                                .as_ref()
                                .map(|price| price.catalogue.unit_amount_cents),
                        },
                    ],
                    subscription: subscription.map(|value| Subscription {
                        status: value.status.into(),
                        trial_end: value.trial_end,
                        current_period_end: value.current_period_end,
                        cancel_at_period_end: value.cancel_at_period_end,
                        payment_failed_at: value.payment_failed_at,
                    }),
                    agent_pool: self.read_agent_pool(queries, workspace, now)?,
                    manageable: role == Role::Owner,
                    checkout_available,
                })
            },
        )
    }
}

pub(super) fn billing_role(
    queries: &mut dyn Queries,
    actor: UserId,
    workspace: OrganizationId,
) -> Result<Role> {
    queries
        .members(workspace)?
        .into_iter()
        .find(|member| member.user_id == Some(actor))
        .map(|member| member.role)
        .ok_or(ApiError::NotFound)
}
