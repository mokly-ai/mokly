//! Committed link changes send Postgres notices with a sequence per link.

use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_domain::ids::ProjectId;
use mkc_live_interface::relay::LiveRelay;
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

use self::support::{LinkNotices, insert_link, insert_project, update_link};
use super::{Database, ready_relay};

#[path = "connect_link_notice_support.rs"]
mod support;

#[tokio::test]
async fn connect_link_notices_follow_committed_changes_in_sequence() {
    let Some(schema) = ScratchSchema::create("connect_link_notices") else {
        return;
    };
    DieselMigrations.migrate(schema.scoped_url()).unwrap();
    let relay = ready_relay(schema.scoped_url()).await;
    let project = ProjectId(Uuid::now_v7());
    let other_project = ProjectId(Uuid::now_v7());
    let mut notices = LinkNotices::new(relay.subscribe(), [project, other_project]);
    let mut database = Database::connect(schema.scoped_url()).await;
    let client = &mut database.client;
    let sandbox = Uuid::now_v7();
    let link = Uuid::now_v7();
    let replacement = Uuid::now_v7();
    let first_replica = Uuid::now_v7();
    let second_replica = Uuid::now_v7();

    insert_project(client, project, "link-notices").await;
    client
        .execute(
            "INSERT INTO connect_replicas (id, heartbeat_at) VALUES ($1, now()), ($2, now())",
            &[&first_replica, &second_replica],
        )
        .await
        .unwrap();
    insert_link(client, project, sandbox, link, "a").await;
    notices
        .assert_after_write(client, "insert first link", Some((project, link, 0)))
        .await;

    for (assignments, replica, sequence) in [
        ("online = true, replica_id = $2", first_replica, 1),
        ("replica_id = $2", second_replica, 2),
    ] {
        update_link(client, assignments, &[&link, &replica]).await;
        notices
            .assert_after_write(client, assignments, Some((project, link, sequence)))
            .await;
    }
    for (assignments, sequence) in [
        ("serve_state = 'starting'", Some(3)),
        (
            "serve_state = 'ready', serve_source = 'bundled', serve_version = '0.1.0'",
            Some(4),
        ),
        ("serve_source = 'checkout'", Some(5)),
        ("serve_version = '0.2.0'", Some(6)),
        (
            "serve_state = 'stopped', serve_source = NULL, serve_version = NULL, serve_retry_seconds = 0",
            Some(7),
        ),
        ("serve_retry_seconds = 30", Some(8)),
        ("serve_state = 'stopped', serve_retry_seconds = 30", None),
        (
            "online_changed_at = online_changed_at + interval '1 second'",
            None,
        ),
        ("notice_sequence = 900", None),
    ] {
        update_link(client, assignments, &[&link]).await;
        notices
            .assert_after_write(
                client,
                assignments,
                sequence.map(|sequence| (project, link, sequence)),
            )
            .await;
    }

    let transaction = client.transaction().await.unwrap();
    update_link(&transaction, "checkout_branch = 'feature'", &[&link]).await;
    let checkout_marker = notices.mark(&transaction).await;
    update_link(&transaction, "goodbye_at = now()", &[&link]).await;
    let goodbye_marker = notices.mark(&transaction).await;
    transaction.commit().await.unwrap();
    notices
        .assert_until(
            checkout_marker,
            "change checkout_branch",
            Some((project, link, 9)),
        )
        .await;
    notices
        .assert_until(
            goodbye_marker,
            "change goodbye_at",
            Some((project, link, 10)),
        )
        .await;

    let rollback = client.transaction().await.unwrap();
    update_link(&rollback, "checkout_branch = 'rolled-back'", &[&link]).await;
    rollback.rollback().await.unwrap();
    notices
        .assert_after_write(client, "roll back checkout_branch update", None)
        .await;
    update_link(client, "ended_at = now()", &[&link]).await;
    notices
        .assert_after_write(client, "change ended_at", Some((project, link, 11)))
        .await;

    let exchange = client.transaction().await.unwrap();
    update_link(&exchange, "replaced_at = now()", &[&link]).await;
    let replaced_marker = notices.mark(&exchange).await;
    insert_link(&exchange, project, sandbox, replacement, "b").await;
    let inserted_marker = notices.mark(&exchange).await;
    exchange.commit().await.unwrap();
    notices
        .assert_until(
            replaced_marker,
            "replace first link",
            Some((project, link, 12)),
        )
        .await;
    notices
        .assert_until(
            inserted_marker,
            "insert replacement link",
            Some((project, replacement, 0)),
        )
        .await;
    update_link(client, "checkout_branch = 'next'", &[&replacement]).await;
    notices
        .assert_after_write(
            client,
            "change replacement checkout_branch",
            Some((project, replacement, 1)),
        )
        .await;

    assert_eq!(
        client
            .execute("DELETE FROM connect_links WHERE id = $1", &[&link])
            .await
            .unwrap(),
        1
    );
    notices
        .assert_after_write(client, "delete first link", None)
        .await;

    insert_project(client, other_project, "other-link-notices").await;
    let second_link = Uuid::now_v7();
    let other_project_link = Uuid::now_v7();
    for (project, link, token_hex) in [
        (project, second_link, "c"),
        (other_project, other_project_link, "d"),
    ] {
        insert_link(client, project, Uuid::now_v7(), link, token_hex).await;
        notices
            .assert_after_write(
                client,
                "insert link for replica sweep",
                Some((project, link, 0)),
            )
            .await;
    }
    for (project, link, sequence) in [
        (project, replacement, 2),
        (project, second_link, 1),
        (other_project, other_project_link, 1),
    ] {
        update_link(
            client,
            "online = true, replica_id = $2",
            &[&link, &second_replica],
        )
        .await;
        notices
            .assert_after_write(
                client,
                "connect link to replica",
                Some((project, link, sequence)),
            )
            .await;
    }

    let updated = client
        .execute(
            "UPDATE connect_links SET online = false, replica_id = NULL WHERE replica_id = $1",
            &[&second_replica],
        )
        .await
        .unwrap();
    assert_eq!(updated, 3);
    notices
        .assert_unordered_after_write(
            client,
            "take replica links offline",
            [
                (project, replacement, 3),
                (project, second_link, 2),
                (other_project, other_project_link, 2),
            ],
        )
        .await;
}
