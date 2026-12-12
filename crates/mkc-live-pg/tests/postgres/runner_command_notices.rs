//! Committed runner commands reach the Postgres listener with their sandbox ID.

use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_domain::ids::ProjectId;
use mkc_live_interface::relay::{InboundEvent, LiveRelay};
use mkc_test_pg::scratch_schema::ScratchSchema;
use tokio::sync::broadcast;
use tokio_postgres::{Client, Transaction};
use uuid::Uuid;

use super::{Database, notice, ready_relay};

#[tokio::test]
async fn a_committed_runner_command_notifies_its_sandbox_and_a_rolled_back_one_does_not() {
    let Some(schema) = ScratchSchema::create("runner_command_notices") else {
        return;
    };
    DieselMigrations.migrate(schema.scoped_url()).unwrap();
    let relay = ready_relay(schema.scoped_url()).await;
    let mut inbound = relay.subscribe();
    let mut database = Database::connect(schema.scoped_url()).await;
    let project = ProjectId(Uuid::now_v7());
    let (rolled_back, committed) = (Uuid::now_v7(), Uuid::now_v7());
    insert_project(&database.client, project).await;
    insert_sandbox(
        &database.client,
        project,
        rolled_back,
        "starter/lisbon-7k2q",
    )
    .await;
    insert_sandbox(&database.client, project, committed, "starter/porto-9x8z").await;

    let transaction = database.client.transaction().await.unwrap();
    queue(&transaction, rolled_back).await;
    transaction.rollback().await.unwrap();
    let transaction = database.client.transaction().await.unwrap();
    queue(&transaction, committed).await;
    transaction.commit().await.unwrap();
    let fence = Uuid::now_v7();
    let transaction = database.client.transaction().await.unwrap();
    notice(&transaction, project, fence, 0).await;
    transaction.commit().await.unwrap();

    let sandboxes = [rolled_back, committed];
    assert_eq!(
        commands_until(&mut inbound, project, fence, &sandboxes).await,
        vec![committed]
    );
}

/// The runner command notices of `sandboxes`, in order, until the fence notice of `project`.
/// The channel spans the database, so notices of other sandboxes are skipped.
async fn commands_until(
    inbound: &mut broadcast::Receiver<InboundEvent>,
    project: ProjectId,
    fence: Uuid,
    sandboxes: &[Uuid],
) -> Vec<Uuid> {
    let mut commands = Vec::new();
    loop {
        match inbound.recv().await.unwrap() {
            InboundEvent::RunnerCommand { sandbox } if sandboxes.contains(&sandbox) => {
                commands.push(sandbox);
            }
            InboundEvent::Notice(event) if event.project == project && event.notice.id == fence => {
                return commands;
            }
            InboundEvent::Gap => panic!("the listener missed notifications"),
            _ => {}
        }
    }
}

async fn queue(transaction: &Transaction<'_>, sandbox: Uuid) {
    transaction
        .execute(
            "INSERT INTO agent_runner_commands
                (sandbox_id, command_id, turn_id, secret_key_id, sealed, created_at)
            VALUES ($1, 'command-1', 'turn-1', 'key-1', '\\x01'::bytea, now())",
            &[&sandbox],
        )
        .await
        .unwrap();
}

async fn insert_project(client: &Client, project: ProjectId) {
    client
        .execute(
            "WITH workspace AS (
                INSERT INTO organizations (id, name, slug, version, created_at)
                VALUES (gen_random_uuid(), 'Runner commands', 'runner-commands', 1, now())
                RETURNING id, slug
            ), workspace_slug AS (
                INSERT INTO organization_slugs (slug, organization_id)
                SELECT slug, id FROM workspace
            ), project AS (
                INSERT INTO projects
                    (id, organization_id, name, slug, repository, config_path, visibility, version)
                SELECT $1, id, 'Runner commands', 'runner-commands', 'test/commands',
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

/// An agent branch named `name`, its session, and its sandbox record `sandbox`.
async fn insert_sandbox(client: &Client, project: ProjectId, sandbox: Uuid, name: &str) {
    client
        .execute(
            "WITH branch AS (
                INSERT INTO agent_branches
                    (id, project_id, name, start_branch, creator_id, creator_name, created_at)
                VALUES (gen_random_uuid(), $1, $2, 'main', gen_random_uuid(), 'Starter', now())
                RETURNING id, project_id
            ), session AS (
                INSERT INTO agent_sessions
                    (id, project_id, agent_branch_id, agent, starter_id, starter_name, created_at)
                SELECT gen_random_uuid(), project_id, id, 'claude', gen_random_uuid(), 'Starter',
                    now() FROM branch
                RETURNING id, project_id, agent_branch_id
            )
            INSERT INTO agent_branch_sandboxes
                (id, project_id, agent_branch_id, state, setup, restart, trigger_session_id,
                operation_id, created_at, unpaused_at, job, job_id)
            SELECT $3, project_id, agent_branch_id, 'starting', 'cloning', false, id,
                gen_random_uuid(), now(), now(), 'create', gen_random_uuid() FROM session",
            &[&project.0, &name, &sandbox],
        )
        .await
        .unwrap();
}
