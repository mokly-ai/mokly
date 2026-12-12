//! Isolated Postgres data for usage ledger scenarios.

use std::sync::Arc;

use chrono::{DateTime, TimeZone, Utc};
use diesel::prelude::*;
use mkc_billing::agent_usage::{ModelAgent, ModelUsage, TokenUsage};
use mkc_billing::entitlements::DatabaseEntitlements;
use mkc_billing::overage_price::VerifiedOveragePrice;
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_db::schema::agent_overage::agent_overage_reports;
use mkc_db::schema::agent_usage::agent_usage_entries;
use mkc_domain::ids::{MemberId, OrganizationId, UserId};
use mkc_domain::slug::WorkspaceSlug;
use mkc_domain::values::{Plan, Role};
use mkc_store_interface::billing_state::SubscriptionStatus;
use mkc_store_interface::billing_subscription::{BillingOverageItem, BillingSubscription};
use mkc_store_interface::member::Member;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::store::{Callback, Queries, Store};
use mkc_store_interface::user::User;
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

use super::stripe_double::{OVERAGE_ITEM, OVERAGE_METER, OVERAGE_PRICE};

pub(super) struct Ledger {
    pub(super) store: Arc<dyn Store>,
    schema: ScratchSchema,
}

impl Ledger {
    pub(super) fn open() -> Option<Self> {
        let schema = ScratchSchema::create("agent_usage")?;
        DieselMigrations.migrate(schema.scoped_url()).unwrap();
        let store = PgStoreFactory {
            runtime: Arc::new(SystemRuntime),
        }
        .connect(schema.scoped_url())
        .unwrap();
        Some(Self { store, schema })
    }

    pub(super) fn transaction<T>(&self, mut operation: impl FnMut(&mut dyn Queries) -> T) -> T {
        let mut result = None;
        self.store
            .transaction(&mut Callback(&mut |queries| {
                result = Some(operation(queries));
                Ok(())
            }))
            .unwrap();
        result.unwrap()
    }

    pub(super) fn workspace(&self, plan: Plan) -> (OrganizationId, UserId) {
        let id = Uuid::now_v7().into();
        let slug: WorkspaceSlug = format!("usage-{}", Uuid::now_v7().simple())
            .parse()
            .unwrap();
        let owner = self.user();
        self.transaction(|queries| {
            queries
                .insert_organization(&Organization {
                    id,
                    name: "Usage workspace".into(),
                    slug: slug.clone(),
                    plan,
                    version: 1,
                    created_at: time(1),
                })
                .unwrap();
        });
        self.member(id, owner, Role::Owner);
        (id, owner)
    }

    pub(super) fn user(&self) -> UserId {
        let id = Uuid::now_v7().into();
        self.transaction(|queries| {
            queries
                .insert_user(&User {
                    id,
                    name: "Usage member".into(),
                    email: format!("{id}@example.com"),
                    created_at: time(1),
                })
                .unwrap();
        });
        id
    }

    pub(super) fn member(&self, workspace: OrganizationId, user: UserId, role: Role) -> MemberId {
        let id = Uuid::now_v7().into();
        self.transaction(|queries| {
            queries
                .insert_member(&Member {
                    id,
                    organization_id: workspace,
                    user_id: Some(user),
                    email: format!("{user}@example.com"),
                    role,
                    version: 1,
                    expires_at: None,
                })
                .unwrap();
        });
        id
    }

    pub(super) fn subscription(
        &self,
        workspace: OrganizationId,
        start: DateTime<Utc>,
        end: DateTime<Utc>,
        ending: bool,
    ) {
        self.transaction(|queries| {
            queries
                .save_billing_subscription(&BillingSubscription {
                    organization_id: workspace,
                    provider_subscription_id: format!("sub_{workspace}"),
                    status: SubscriptionStatus::Active,
                    overage_item: Some(BillingOverageItem {
                        id: OVERAGE_ITEM.into(),
                        price_id: Some(OVERAGE_PRICE.into()),
                        meter_id: Some(OVERAGE_METER.into()),
                        move_after: None,
                    }),
                    current_period_start: Some(start),
                    current_period_end: Some(end),
                    trial_end: None,
                    cancel_at_period_end: ending,
                    payment_failed_at: None,
                    payment_updated_at: None,
                    updated_at: start,
                    seats_checked_at: None,
                    version: 1,
                })
                .unwrap();
        });
    }

    pub(super) fn limit(&self, workspace: OrganizationId, dollars: i32) {
        self.transaction(|queries| {
            queries.lock_agent_billing(workspace).unwrap().unwrap();
            queries.set_agent_overage_limit(workspace, dollars).unwrap();
        });
    }

    pub(super) fn reports(&self) -> Vec<(Uuid, i64, DateTime<Utc>, DateTime<Utc>)> {
        agent_overage_reports::table
            .select((
                agent_overage_reports::id,
                agent_overage_reports::cents,
                agent_overage_reports::period_start,
                agent_overage_reports::occurred_at,
            ))
            .order(agent_overage_reports::occurred_at)
            .load(&mut self.connection())
            .unwrap()
    }

    pub(super) fn entry_count(&self) -> i64 {
        agent_usage_entries::table
            .count()
            .get_result(&mut self.connection())
            .unwrap()
    }

    pub(super) fn connection(&self) -> PgConnection {
        PgConnection::establish(self.schema.scoped_url()).unwrap()
    }

    pub(super) fn database_url(&self) -> &str {
        self.schema.scoped_url()
    }
}

pub(super) fn time(day: u32) -> DateTime<Utc> {
    Utc.with_ymd_and_hms(2026, 12, day, 0, 0, 0).unwrap()
}

pub(super) fn verified_price() -> VerifiedOveragePrice {
    VerifiedOveragePrice {
        price_id: OVERAGE_PRICE.into(),
        meter_id: OVERAGE_METER.into(),
    }
}

pub(super) fn verified_policy() -> DatabaseEntitlements {
    DatabaseEntitlements::new(Some(verified_price()))
}

pub(super) fn model(searches: u64) -> ModelUsage {
    ModelUsage {
        turn_id: "observed-turn".into(),
        login_id: "mokly".into(),
        agent: ModelAgent::Claude,
        model: Some("claude-sonnet-5".into()),
        tokens: TokenUsage::default(),
        provider_usage: Some(format!(
            r#"{{"server_tool_use":{{"web_search_requests":{searches}}}}}"#
        )),
        provider_tool_usage: None,
        service_tier: None,
        web_searches: None,
        partial: false,
    }
}
