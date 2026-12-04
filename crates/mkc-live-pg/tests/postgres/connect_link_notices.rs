//! Committed link changes send Postgres notices with a sequence per link.

use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_domain::ids::ProjectId;
use mkc_live_interface::messages::Notice;
use mkc_live_interface::relay::{InboundEvent, LiveRelay};
use mkc_test_pg::scratch_schema::ScratchSchema;
use tokio_postgres::types::ToSql;
use tokio_postgres::{Client, GenericClient};
use uuid::Uuid;

use super::{Database, notice, ready_relay, receive_project};

#[tokio::test]
async fn connect_link_notices_follow_committed_changes_in_sequence() {
    let Some(schema) = ScratchSchema::create("connect_link_notices") else {
        return;
    };
    DieselMigrations.migrate(schema.scoped_url()).unwrap();
    let relay = ready_relay(schema.scoped_url()).await;
    let mut inbound = relay.subscribe();
    let mut database = Database::connect(schema.scoped_url()).await;
    let client = &mut database.client;
    let project = ProjectId(Uuid::now_v7());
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

    update_link(
        client,
        "online = true, replica_id = $2",
        &[&link, &first_replica],
    )
    .await;
    update_link(client, "replica_id = $2", &[&link, &second_replica]).await;
    for assignments in [
        "serve_state = 'starting'",
        "serve_state = 'ready', serve_source = 'bundled', serve_version = '0.1.0'",
        "serve_source = 'checkout'",
        "serve_version = '0.2.0'",
        "serve_state = 'stopped', serve_source = NULL, serve_version = NULL, serve_retry_seconds = 0",
        "serve_retry_seconds = 30",
        "serve_state = 'stopped', serve_retry_seconds = 30",
        "online_changed_at = online_changed_at + interval '1 second'",
        "notice_sequence = 900",
    ] {
        update_link(client, assignments, &[&link]).await;
    }

    let transaction = client.transaction().await.unwrap();
    update_link(&transaction, "checkout_branch = 'feature'", &[&link]).await;
    update_link(&transaction, "goodbye_at = now()", &[&link]).await;
    transaction.commit().await.unwrap();

    let rollback = client.transaction().await.unwrap();
    update_link(&rollback, "checkout_branch = 'rolled-back'", &[&link]).await;
    rollback.rollback().await.unwrap();
    update_link(client, "ended_at = now()", &[&link]).await;

    let exchange = client.transaction().await.unwrap();
    update_link(&exchange, "replaced_at = now()", &[&link]).await;
    insert_link(&exchange, project, sandbox, replacement, "b").await;
    exchange.commit().await.unwrap();
    update_link(client, "checkout_branch = 'next'", &[&replacement]).await;

    assert_eq!(
        client
            .execute("DELETE FROM connect_links WHERE id = $1", &[&link])
            .await
            .unwrap(),
        1
    );
    let fence = Uuid::now_v7();
    let transaction = client.transaction().await.unwrap();
    notice(&transaction, project, fence, 0).await;
    transaction.commit().await.unwrap();

    let mut actual = Vec::new();
    loop {
        let InboundEvent::Notice(event) = receive_project(&mut inbound, project).await else {
            panic!("expected a project notice");
        };
        if event.notice.id == fence {
            break;
        }
        actual.push(event.notice);
    }
    let expected = [
        (link, 0),
        (link, 1),
        (link, 2),
        (link, 3),
        (link, 4),
        (link, 5),
        (link, 6),
        (link, 7),
        (link, 8),
        (link, 9),
        (link, 10),
        (link, 11),
        (link, 12),
        (replacement, 0),
        (replacement, 1),
    ]
    .map(|(id, sequence)| Notice {
        kind: "connect-link".into(),
        id,
        sequence,
    });
    assert_eq!(actual, expected);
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
