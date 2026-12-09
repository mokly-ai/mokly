//! Fixtures and notice assertions for the connect link tests.

use mkc_domain::ids::ProjectId;
use mkc_live_interface::messages::Notice;
use mkc_live_interface::relay::{InboundEvent, ProjectNotice};
use tokio::sync::broadcast;
use tokio_postgres::types::ToSql;
use tokio_postgres::{Client, GenericClient, Transaction};
use uuid::Uuid;

use crate::notice;

/// Receives link notices for the two projects in the test.
pub(super) struct LinkNotices {
    inbound: broadcast::Receiver<InboundEvent>,
    projects: [ProjectId; 2],
}

impl LinkNotices {
    /// Track the projects and send markers to the first project.
    pub(super) fn new(
        inbound: broadcast::Receiver<InboundEvent>,
        projects: [ProjectId; 2],
    ) -> Self {
        Self { inbound, projects }
    }

    /// Queue a marker in the given transaction.
    pub(super) async fn mark(&self, transaction: &Transaction<'_>) -> Uuid {
        let marker = Uuid::now_v7();
        notice(transaction, self.projects[0], marker, 0).await;
        marker
    }

    /// Check the exact notices for a write that has committed.
    pub(super) async fn assert_after_write(
        &mut self,
        client: &mut Client,
        write: &str,
        expected: Option<(ProjectId, Uuid, i64)>,
    ) {
        let marker = self.mark_after_write(client).await;
        self.assert_until(marker, write, expected).await;
    }

    /// Check the ordered notice list up to a marker.
    pub(super) async fn assert_until(
        &mut self,
        marker: Uuid,
        write: &str,
        expected: Option<(ProjectId, Uuid, i64)>,
    ) {
        let actual = self.collect_until(marker, write).await;
        let expected = expected.map(link_notice);
        assert_eq!(actual.as_slice(), expected.as_slice(), "{write}");
    }

    /// Check one statement whose row order is unspecified.
    pub(super) async fn assert_unordered_after_write(
        &mut self,
        client: &mut Client,
        write: &str,
        expected: [(ProjectId, Uuid, i64); 3],
    ) {
        let marker = self.mark_after_write(client).await;
        let mut actual = self.collect_until(marker, write).await;
        let mut expected = expected.map(link_notice);
        let key = |event: &ProjectNotice| (event.project, event.notice.id, event.notice.sequence);
        actual.sort_by_key(key);
        expected.sort_by_key(key);
        assert_eq!(actual.as_slice(), expected.as_slice(), "{write}");
    }

    async fn mark_after_write(&self, client: &mut Client) -> Uuid {
        let transaction = client.transaction().await.unwrap();
        let marker = self.mark(&transaction).await;
        transaction.commit().await.unwrap();
        marker
    }

    async fn collect_until(&mut self, marker: Uuid, write: &str) -> Vec<ProjectNotice> {
        let mut actual = Vec::new();
        loop {
            match self.inbound.recv().await.unwrap() {
                InboundEvent::Notice(event)
                    if event.project == self.projects[0] && event.notice.id == marker =>
                {
                    return actual;
                }
                InboundEvent::Notice(event) if self.projects.contains(&event.project) => {
                    actual.push(event);
                }
                InboundEvent::Relay(event) if self.projects.contains(&event.project) => {
                    panic!("unexpected relay event after {write}");
                }
                InboundEvent::Gap => panic!("missed project notices after {write}"),
                _ => {}
            }
        }
    }
}

fn link_notice((project, id, sequence): (ProjectId, Uuid, i64)) -> ProjectNotice {
    ProjectNotice {
        project,
        notice: Notice {
            kind: "connect-link".into(),
            id,
            sequence,
        },
    }
}

/// Insert a project and its workspace with the given slug.
pub(super) async fn insert_project(client: &Client, project: ProjectId, slug: &str) {
    client
        .execute(
            "WITH workspace AS (
                INSERT INTO organizations (id, name, slug, version, created_at)
                VALUES (gen_random_uuid(), 'Link notices', $2, 1, now())
                RETURNING id, slug
            ), workspace_slug AS (
                INSERT INTO organization_slugs (slug, organization_id)
                SELECT slug, id FROM workspace
            ), project AS (
                INSERT INTO projects
                    (id, organization_id, name, slug, repository, config_path, visibility, version)
                SELECT $1, id, 'Link notices', $2, 'test/notices',
                    'mokly.config.json', 'private', 1 FROM workspace
                RETURNING id, organization_id, slug
            )
            INSERT INTO project_slugs (organization_id, slug, project_id)
            SELECT organization_id, slug, id FROM project",
            &[&project.0, &slug],
        )
        .await
        .unwrap();
}

/// Insert an offline link with an explicit sequence of 99.
pub(super) async fn insert_link(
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

/// Apply the assignments to one link selected by ID.
pub(super) async fn update_link(
    client: &impl GenericClient,
    assignments: &str,
    parameters: &[&(dyn ToSql + Sync)],
) {
    let statement = format!("UPDATE connect_links SET {assignments} WHERE id = $1");
    let updated = client.execute(&statement, parameters).await.unwrap();
    assert_eq!(updated, 1, "{assignments}");
}
