//! Shared overage eligibility in the ledger, pool reads, and agent routes.

use chrono::Duration;
use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::{DatabaseEntitlements, Entitlements};
use mkc_domain::ids::ProjectId;
use mkc_domain::values::{Plan, Visibility};
use mkc_store_interface::agent_usage::AgentChargeSplit;
use mkc_store_interface::billing_state::SubscriptionStatus;
use mkc_store_interface::billing_subscription::BillingSubscription;
use mkc_store_interface::github_identity::GitHubIdentity;
use mkc_store_interface::project::Project;
use reqwest::Method;
use serde_json::json;
use uuid::Uuid;

use crate::installed::seed_installed_repository;

use super::agent_usage_support::{Ledger, model, time, verified_policy};
use super::harness::Harness;
use super::lifecycle_support::report_subscription;
use super::review_fixes_support::{live_workspace, parse_workspace};
use super::stripe_scenarios::PriceScenario;

#[test]
fn unbillable_team_periods_keep_included_use_and_absorb_overage() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    type Change = fn(&mut BillingSubscription);
    let cases: [(&str, Change); 6] = [
        ("missing metered item", |row| row.overage_item = None),
        ("legacy unconfirmed item", |row| {
            let item = row.overage_item.as_mut().unwrap();
            item.price_id = None;
            item.meter_id = None;
        }),
        ("different meter", |row| {
            row.overage_item.as_mut().unwrap().meter_id = Some("mtr_other".into());
        }),
        ("no Stripe window", |row| row.current_period_end = None),
        ("trialing without a trial end", |row| {
            row.status = SubscriptionStatus::Trialing
        }),
        ("before a saved trial end", |row| {
            row.trial_end = Some(time(8))
        }),
    ];
    for (case, change) in cases {
        let (team, payer) = db.workspace(Plan::Team);
        db.subscription(team, time(1), time(29), false);
        db.limit(team, 10);
        db.transaction(|queries| {
            let mut subscription = queries.billing_subscription(team).unwrap().unwrap();
            change(&mut subscription);
            queries.save_billing_subscription(&subscription).unwrap();
        });
        db.transaction(|queries| {
            let at = time(3);
            let charge = policy
                .charge_model_usage(queries, Uuid::now_v7(), team, payer, &model(801), at)
                .unwrap();
            assert_eq!(
                charge.split,
                AgentChargeSplit {
                    pool_nanocents: 800_000_000_000,
                    absorbed_nanocents: 1_000_000_000,
                    ..AgentChargeSplit::default()
                },
                "{case}"
            );
            let sandbox = policy
                .charge_sandbox_time(
                    queries,
                    Uuid::now_v7(),
                    team,
                    Uuid::now_v7(),
                    at,
                    at + Duration::seconds(72_200),
                )
                .unwrap();
            assert_eq!(
                sandbox.split,
                AgentChargeSplit {
                    pool_seconds: 72_000,
                    absorbed_nanocents: 1_000_000_000,
                    ..AgentChargeSplit::default()
                },
                "{case}"
            );
            assert!(
                !policy
                    .mokly_credits_available(queries, team, payer, at)
                    .unwrap(),
                "{case}"
            );
            assert!(
                !policy.sandbox_time_available(queries, team, at).unwrap(),
                "{case}"
            );
            let pool = policy.read_agent_pool(queries, team, at).unwrap();
            assert_eq!(pool.plan, Plan::Team, "{case}");
            assert!(pool.credits_spent, "{case}");
            assert!(pool.minutes_spent, "{case}");
            assert_eq!(pool.overage_spent_cents, Some(0), "{case}");
        });
    }
    assert_eq!(db.reports(), vec![]);
}

#[test]
fn team_starts_with_remaining_overage_room_after_its_minutes_are_spent() {
    let Some(app) = Harness::start_with_price_scenario(PriceScenario::VerifiedOverage) else {
        return;
    };
    let workspace = live_workspace(&app, "Team minutes", "evt_teamminutes");
    report_subscription(
        &app,
        "evt_teamminutespaid",
        "active",
        false,
        &format!("/v1/workspaces/{workspace}/billing"),
    );
    let organization = parse_workspace(&workspace);
    let project = ProjectId(Uuid::now_v7());
    let now = app.runtime.now();
    app.queries(&mut |queries| {
        queries
            .save_github_identity(&GitHubIdentity {
                github_user_id: 1,
                user_id: app.owner.user,
                login: "editor".into(),
                name: None,
                created_at: now,
            })
            .unwrap();
        queries
            .insert_project(&Project {
                id: project,
                organization_id: organization,
                repository: "mokly-ai/mokly".into(),
                config_path: "mokly.config.json".into(),
                slug: "team-minutes".parse().unwrap(),
                name: "Team minutes".into(),
                visibility: Visibility::Public,
                require_approval: false,
                automatic_builds: false,
                version: 1,
            })
            .unwrap();
        let repository =
            seed_installed_repository(queries, organization, "mokly-ai/mokly").unwrap();
        queries.link_github_project(project, repository).unwrap();
        DatabaseEntitlements::default()
            .charge_sandbox_time(
                queries,
                Uuid::now_v7(),
                organization,
                Uuid::now_v7(),
                now - Duration::minutes(1_200),
                now,
            )
            .unwrap();
    });
    let path = format!("/v1/projects/{project}/agent-branches");
    let start = || {
        app.request(Method::POST, &path)
            .json(&json!({"startBranch": "main", "message": "Make a change"}))
            .send()
            .unwrap()
    };
    let refused = app.json(start(), 400);
    assert_eq!(refused["error"]["reason"], "agent-minutes-spent");
    assert_eq!(
        refused["error"]["data"],
        json!({
            "plan": "team", "resetsAt": "2026-12-29T00:00:00Z", "minutes": 1_200
        })
    );
    let limit = app.json(
        app.request(
            Method::PUT,
            &format!("/v1/workspaces/{workspace}/billing/agent-overage-limit"),
        )
        .json(&json!({"limitUsd": 1}))
        .send()
        .unwrap(),
        200,
    );
    assert_eq!(limit["minutesSpent"], false);
    app.json(start(), 201);
}
