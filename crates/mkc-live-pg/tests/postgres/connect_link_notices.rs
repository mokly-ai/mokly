//! Committed link changes send Postgres notices with a sequence per link.

use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_domain::ids::ProjectId;
use mkc_live_interface::messages::Notice;
use mkc_live_interface::relay::{InboundEvent, LiveRelay};
use mkc_test_pg::scratch_schema::ScratchSchema;
use tokio::sync::broadcast;
use tokio_postgres::types::ToSql;
use tokio_postgres::{Client, GenericClient, Transaction};
use uuid::Uuid;

use super::{Database, notice, ready_relay, receive_project};

#[tokio::test]
async fn connect_link_notices_follow_committed_changes_in_sequence() {
    let Some(schema) = ScratchSchema::create("connect_link_notices") else {
        return;
    };
    DieselMigrations.migrate(schema.scoped_url()).unwrap();
    let relay = ready_relay(schema.scoped_url()).await;
    let project = ProjectId(Uuid::now_v7());
    let mut notices = LinkNotices {
        inbound: relay.subscribe(),
        project,
    };
    let mut database = Database::connect(schema.scoped_url()).await;
    let client = &mut database.client;
    let sandbox = Uuid::now_v7();
    let link = Uuid::now_v7();
    let replacement = Uuid::now_v7();
    let first_replica = Uuid::now_v7();
    let second_replica = Uuid::now_v7();

    insert_project(client, project).await;
    client
        .execute(
            "INSERT INTO connect_replicas (id, heartbeat_at) VALUES ($1, now()), ($2, now())",
            &[&first_replica, &second_replica],
        )
        .await
        .unwrap();
    insert_link(client, project, sandbox, link, "a").await;
    notices
        .assert_after_write(client, "insert first link", Some((link, 0)))
        .await;

    for (assignments, replica, sequence) in [
        ("online = true, replica_id = $2", first_replica, 1),
        ("replica_id = $2", second_replica, 2),
    ] {
        update_link(client, assignments, &[&link, &replica]).await;
        notices
            .assert_after_write(client, assignments, Some((link, sequence)))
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
                sequence.map(|sequence| (link, sequence)),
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
        .assert_until(checkout_marker, "change checkout_branch", Some((link, 9)))
        .await;
    notices
        .assert_until(goodbye_marker, "change goodbye_at", Some((link, 10)))
        .await;

    let rollback = client.transaction().await.unwrap();
    update_link(&rollback, "checkout_branch = 'rolled-back'", &[&link]).await;
    rollback.rollback().await.unwrap();
    notices
        .assert_after_write(client, "roll back checkout_branch update", None)
        .await;
    update_link(client, "ended_at = now()", &[&link]).await;
    notices
        .assert_after_write(client, "change ended_at", Some((link, 11)))
        .await;

    let exchange = client.transaction().await.unwrap();
    update_link(&exchange, "replaced_at = now()", &[&link]).await;
    let replaced_marker = notices.mark(&exchange).await;
    insert_link(&exchange, project, sandbox, replacement, "b").await;
    let inserted_marker = notices.mark(&exchange).await;
    exchange.commit().await.unwrap();
    notices
        .assert_until(replaced_marker, "replace first link", Some((link, 12)))
        .await;
    notices
        .assert_until(
            inserted_marker,
            "insert replacement link",
            Some((replacement, 0)),
        )
        .await;
    update_link(client, "checkout_branch = 'next'", &[&replacement]).await;
    notices
        .assert_after_write(
            client,
            "change replacement checkout_branch",
            Some((replacement, 1)),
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
}

struct LinkNotices {
    inbound: broadcast::Receiver<InboundEvent>,
    project: ProjectId,
}

impl LinkNotices {
    async fn mark(&self, transaction: &Transaction<'_>) -> Uuid {
        let marker = Uuid::now_v7();
        notice(transaction, self.project, marker, 0).await;
        marker
    }

    async fn assert_after_write(
        &mut self,
        client: &mut Client,
        write: &str,
        expected: Option<(Uuid, i64)>,
    ) {
        let transaction = client.transaction().await.unwrap();
        let marker = self.mark(&transaction).await;
        transaction.commit().await.unwrap();
        self.assert_until(marker, write, expected).await;
    }

    async fn assert_until(&mut self, marker: Uuid, write: &str, expected: Option<(Uuid, i64)>) {
        let mut actual = Vec::new();
        loop {
            let InboundEvent::Notice(event) =
                receive_project(&mut self.inbound, self.project).await
            else {
                panic!("expected a project notice after {write}");
            };
            if event.notice.id == marker {
                break;
            }
            actual.push(event.notice);
        }
        let expected = expected.map(|(id, sequence)| Notice {
            kind: "connect-link".into(),
            id,
            sequence,
        });
        assert_eq!(actual.as_slice(), expected.as_slice(), "{write}");
    }
}

async fn insert_project(client: &Client, project: ProjectId) {
    client
        .execute(
            "WITH workspace AS (
                INSERT INTO organizations (id, name, slug, version, created_at)
                VALUES (gen_random_uuid(), 'Link notices', 'link-notices', 1, now())
                RETURNING id, slug
            ), workspace_slug AS (
                INSERT INTO organization_slugs (slug, organization_id)
                SELECT slug, id FROM workspace
            ), project AS (
                INSERT INTO projects
                    (id, organization_id, name, slug, repository, config_path, visibility, version)
                SELECT $1, id, 'Link notices', 'link-notices', 'test/notices',
                    'mokly.config.json', 'private', 1 FROM workspace
                RETURNING id, organization_id, slug
            )
            INSERT INTO project_slugs (organization_id, slug, project_id)
            SELECT organization_id, slug, id FROM project",
            &[&project.0],
        )
        .await
        .unwrap();
}

async fn insert_link(
    client: &impl GenericClient,
    project: ProjectId,
    sandbox: Uuid,
    link: Uuid,
    token_hex: &str,
) {
    client
        .execute(
            "INSERT INTO connect_links
                (id, sandbox_id, project_id, branch, token_hash, link_version, mokly_version,
                platform, machine_label, checkout_id, head_sha, created_at, online_changed_at,
                notice_sequence)
            VALUES ($1, $2, $3, 'main', repeat($4, 64), 1, '0.1.0',
                'linux', 'Test machine', 'checkout', repeat('a', 40), now(), now(), 99)",
            &[&link, &sandbox, &project.0, &token_hex],
        )
        .await
        .unwrap();
}

async fn update_link(
    client: &impl GenericClient,
    assignments: &str,
    parameters: &[&(dyn ToSql + Sync)],
) {
    let statement = format!("UPDATE connect_links SET {assignments} WHERE id = $1");
    let updated = client.execute(&statement, parameters).await.unwrap();
    assert_eq!(updated, 1, "{assignments}");
}
