//! Scheduled cleanup and counting commands run without GitHub or serving credentials.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::process::Command;

use chrono::{Duration, Utc};
use diesel::prelude::*;
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_db::schema::connect::connect_replicas;
use mkc_test_pg::scratch_schema::ScratchSchema;
use serde_json::Value;
use tempfile::TempDir;
use uuid::Uuid;

#[test]
fn cleanup_commands_run_without_github_or_serving_configuration() {
    let Some(schema) = ScratchSchema::create("maintenance_cli") else {
        return;
    };
    let migrations: &dyn MigrationRunner = &DieselMigrations;
    migrations.migrate(schema.scoped_url()).unwrap();
    let objects = TempDir::new().unwrap();
    for (command, message, counts) in [
        (
            "prune",
            "connect records pruned",
            vec!["codes", "links", "replicas"],
        ),
        (
            "maintain-publications",
            "publication maintenance complete",
            vec!["abandoned", "pruned", "blobs", "orphans"],
        ),
        (
            "prune-github",
            "GitHub records pruned",
            vec!["oauth_flows", "deliveries"],
        ),
        (
            "record-daily-counts",
            "daily counts recorded",
            vec![
                "users",
                "sign_ups",
                "builds",
                "active_30_days",
                "active_90_days",
                "free_workspaces",
                "team_workspaces",
                "projects",
                "publications",
                "stored_bytes",
                "subscriptions",
                "editor_seats",
                "collaborator_seats",
            ],
        ),
    ] {
        let mut process = Command::new("timeout");
        process
            .args(["30", env!("CARGO_BIN_EXE_mkc-api"), command])
            .env_clear()
            .env("MKC_DATABASE_URL", schema.scoped_url());
        if command == "maintain-publications" {
            process
                .env("MKC_ENV", "development")
                .env("MKC_FILE_STORE", "local")
                .env("MKC_FILE_STORE_ROOT", objects.path());
        }
        let output = process.output().unwrap();
        assert!(
            output.status.success(),
            "{command}: {}{}",
            String::from_utf8_lossy(&output.stdout),
            String::from_utf8_lossy(&output.stderr)
        );
        let events: Vec<Value> = String::from_utf8(output.stdout)
            .unwrap()
            .lines()
            .map(|line| serde_json::from_str(line).unwrap())
            .collect();
        let report = events
            .iter()
            .find(|event| event["fields"]["message"] == message)
            .unwrap_or_else(|| panic!("{command} emitted no completion report: {events:?}"));
        for count in counts {
            assert_eq!(report["fields"][count], 0, "{command}: {count}");
        }
        assert_eq!(report["fields"].get("expired"), None);
    }
}

#[test]
fn prune_keeps_connect_records_for_the_link_retention_window() {
    let Some(schema) = ScratchSchema::create("connect_prune_window") else {
        return;
    };
    DieselMigrations.migrate(schema.scoped_url()).unwrap();
    let mut connection = PgConnection::establish(schema.scoped_url()).unwrap();
    let now = Utc::now();
    let expired = Uuid::from_u128(1);
    let retained = Uuid::from_u128(2);
    diesel::insert_into(connect_replicas::table)
        .values([
            (
                connect_replicas::id.eq(expired),
                connect_replicas::heartbeat_at.eq(now - Duration::hours(2)),
            ),
            (
                connect_replicas::id.eq(retained),
                connect_replicas::heartbeat_at.eq(now - Duration::minutes(30)),
            ),
        ])
        .execute(&mut connection)
        .unwrap();

    let output = Command::new("timeout")
        .args(["30", env!("CARGO_BIN_EXE_mkc-api"), "prune"])
        .env_clear()
        .env("MKC_DATABASE_URL", schema.scoped_url())
        .env("MKC_AUTH_LINK_RETENTION_SECONDS", "3600")
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{}{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );

    let remaining = connect_replicas::table
        .select(connect_replicas::id)
        .order(connect_replicas::id)
        .load::<Uuid>(&mut connection)
        .unwrap();
    assert_eq!(
        remaining,
        [retained],
        "only the recent replica should remain"
    );

    let report = String::from_utf8(output.stdout)
        .unwrap()
        .lines()
        .map(|line| serde_json::from_str::<Value>(line).unwrap())
        .find(|event| event["fields"]["message"] == "connect records pruned")
        .expect("prune emitted no connect report");
    assert_eq!(report["fields"]["replicas"], 1);
    assert_eq!(report["fields"]["codes"], 0);
    assert_eq!(report["fields"]["links"], 0);
}
