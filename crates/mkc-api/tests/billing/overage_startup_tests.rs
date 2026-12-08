//! A serving API delivers an overage report through the production Stripe adapter.

use std::thread;
use std::time::{Duration, Instant};

use chrono::{DateTime, Utc};
use diesel::connection::SimpleConnection;
use diesel::prelude::*;
use mkc_auth::runtime::Runtime;
use mkc_db::schema::agent_overage::agent_overage_reports;
use mkc_store_interface::agent_usage::{AgentOverageReport, AgentPoolPeriod};
use reqwest::Method;
use serde_json::json;
use uuid::Uuid;

use super::agent_usage_support::time;
use super::harness::Harness;
use super::review_fixes_support::{create_workspace, field, parse_workspace};

#[test]
fn serving_api_sends_due_agent_overage_through_system_stripe() {
    let Some(app) = Harness::start_with_system_billing() else {
        return;
    };
    let workspace = create_workspace(&app, "Serving overage delivery");
    app.json(
        app.request(
            Method::POST,
            &format!("/v1/workspaces/{workspace}/billing/checkout"),
        )
        .json(&json!({}))
        .send()
        .unwrap(),
        201,
    );
    let mut listener = watch_sent_reports(&app);
    let organization = parse_workspace(&workspace);
    let occurred_at = app.runtime.now();
    let id = Uuid::now_v7();
    app.queries(&mut |queries| {
        queries
            .save_agent_pool_period(
                organization,
                &AgentPoolPeriod {
                    start: time(1),
                    end: time(29),
                    stripe_period: true,
                    included_seconds: 72_000,
                    included_nanocents: 800_000_000_000,
                    reported_cents: 7,
                },
            )
            .unwrap();
        queries
            .insert_agent_overage_report(&AgentOverageReport {
                id,
                organization,
                period_start: time(1),
                cents: 7,
                occurred_at,
            })
            .unwrap();
    });

    let identifier = id.to_string();
    wait_for_report(&mut listener, &identifier);
    let sent: Option<DateTime<Utc>> = agent_overage_reports::table
        .find(id)
        .select(agent_overage_reports::sent_at)
        .first(&mut listener)
        .unwrap();
    assert_eq!(sent, Some(occurred_at));
    let requests: Vec<_> = app
        .stripe
        .calls()
        .into_iter()
        .filter(|call| call.method == "POST" && call.path == "/v1/billing/meter_events")
        .collect();
    let [request] = requests.as_slice() else {
        panic!("expected one meter event, got {requests:?}")
    };
    assert_eq!(field(request, "identifier"), Some(identifier.as_str()));
    assert_eq!(field(request, "payload[value]"), Some("7"));
}

#[test]
fn serving_api_retries_an_unanswered_overage_check_without_restart() {
    let Some(app) = Harness::start_with_retrying_system_billing() else {
        return;
    };
    let workspace = create_workspace(&app, "Retry overage verification");
    app.json(
        app.request(
            Method::POST,
            &format!("/v1/workspaces/{workspace}/billing/checkout"),
        )
        .json(&json!({}))
        .send()
        .unwrap(),
        201,
    );
    let mut listener = watch_sent_reports(&app);
    let organization = parse_workspace(&workspace);
    let occurred_at = app.runtime.now();
    let id = Uuid::now_v7();
    app.queries(&mut |queries| {
        queries
            .save_agent_pool_period(
                organization,
                &AgentPoolPeriod {
                    start: time(1),
                    end: time(29),
                    stripe_period: true,
                    included_seconds: 72_000,
                    included_nanocents: 800_000_000_000,
                    reported_cents: 7,
                },
            )
            .unwrap();
        queries
            .insert_agent_overage_report(&AgentOverageReport {
                id,
                organization,
                period_start: time(1),
                cents: 7,
                occurred_at,
            })
            .unwrap();
    });

    let identifier = id.to_string();
    wait_for_report(&mut listener, &identifier);
    let sent: Option<DateTime<Utc>> = agent_overage_reports::table
        .find(id)
        .select(agent_overage_reports::sent_at)
        .first(&mut listener)
        .unwrap();
    assert_eq!(sent, Some(occurred_at));
}

fn watch_sent_reports(app: &Harness) -> PgConnection {
    let mut connection = PgConnection::establish(app.database_url()).unwrap();
    connection
        .batch_execute(
            "\
        CREATE FUNCTION notify_sent_agent_overage() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            PERFORM pg_notify('sent_agent_overage', NEW.id::text);
            RETURN NEW;
        END;
        $$;
        CREATE TRIGGER notify_sent_agent_overage AFTER UPDATE OF sent_at ON agent_overage_reports
            FOR EACH ROW WHEN (OLD.sent_at IS NULL AND NEW.sent_at IS NOT NULL)
            EXECUTE FUNCTION notify_sent_agent_overage();
        LISTEN sent_agent_overage;
    ",
        )
        .unwrap();
    connection
}

fn wait_for_report(connection: &mut PgConnection, identifier: &str) {
    let deadline = Instant::now() + Duration::from_secs(15);
    loop {
        if connection
            .notifications_iter()
            .any(|event| event.unwrap().payload == identifier)
        {
            return;
        }
        assert!(
            Instant::now() < deadline,
            "report {identifier} was not marked sent"
        );
        thread::yield_now();
    }
}
