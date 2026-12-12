//! Agent session fixtures isolated by transaction and Postgres schema.

use std::sync::Arc;

use chrono::{DateTime, Utc};
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_domain::ids::{InstallationId, ProjectId, RepositoryId};
use mkc_domain::values::{Plan, Visibility};
use mkc_store_interface::error::Result;
use mkc_store_interface::github_installation::Installation;
use mkc_store_interface::github_repository::Repository;
use mkc_store_interface::github_state::AccountKind;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::{Decision, Queries, Transaction};
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

/// The GitHub installation for the repository fixtures.
pub(super) const INSTALLATION: InstallationId = InstallationId(Uuid::from_u128(201));

/// The repository linked to a fixture project.
pub(super) const LINKED: RepositoryId = RepositoryId(Uuid::from_u128(202));

pub(super) struct Fixture {
    pub(super) project: ProjectId,
    pub(super) other: ProjectId,
}

pub(super) fn time(seconds: i64) -> DateTime<Utc> {
    DateTime::from_timestamp(1_700_000_000 + seconds, 0).unwrap()
}

struct Scenario<'a>(&'a mut dyn FnMut(&mut dyn Queries, &Fixture) -> Result<()>);

impl Transaction for Scenario<'_> {
    fn run(&mut self, queries: &mut dyn Queries) -> Result<Decision> {
        let fixture = projects(queries)?;
        (self.0)(queries, &fixture)?;
        Ok(Decision::Rollback)
    }
}

/// Insert the workspace and its two projects.
pub(super) fn projects(queries: &mut dyn Queries) -> Result<Fixture> {
    let workspace = Uuid::from_u128(100).into();
    queries.insert_organization(&Organization {
        id: workspace,
        name: "Agent sessions".into(),
        slug: "agents".parse().unwrap(),
        version: 1,
        created_at: time(0),
        plan: Plan::Free,
    })?;
    let fixture = Fixture {
        project: Uuid::from_u128(101).into(),
        other: Uuid::from_u128(102).into(),
    };
    for (id, slug) in [(fixture.project, "product"), (fixture.other, "other")] {
        queries.insert_project(&Project {
            id,
            organization_id: workspace,
            slug: slug.parse().unwrap(),
            repository: "mokly-ai/mokly".into(),
            config_path: format!("{slug}.json"),
            name: slug.into(),
            visibility: Visibility::Public,
            require_approval: false,
            automatic_builds: false,
            version: 1,
        })?;
    }
    Ok(fixture)
}

/// Install GitHub and link the repository with the given default branch.
pub(super) fn link_repository(
    queries: &mut dyn Queries,
    project: ProjectId,
    default_branch: &str,
) -> Result<()> {
    let workspace = queries.project(project)?.unwrap().organization_id;
    queries.save_github_installation(&Installation {
        id: INSTALLATION,
        github_id: 41,
        app_id: 1,
        organization_id: Some(workspace),
        account_id: 42,
        account_name: "mokly-ai".into(),
        account_kind: AccountKind::Organization,
        manage_url: "https://github.com/settings/installations/41".into(),
        active: true,
        connected: true,
        updated_at: time(0),
    })?;
    queries.save_github_repository(&Repository {
        id: LINKED,
        installation_id: INSTALLATION,
        github_id: 43,
        full_name: "mokly-ai/mokly".into(),
        default_branch: default_branch.into(),
        private: false,
        active: true,
    })?;
    queries.link_github_project(project, LINKED)
}

pub(super) fn run(scenario: &mut dyn FnMut(&mut dyn Queries, &Fixture) -> Result<()>) {
    let Some(schema) = ScratchSchema::create("agent_sessions_store") else {
        return;
    };
    DieselMigrations.migrate(schema.scoped_url()).unwrap();
    let store = PgStoreFactory {
        runtime: Arc::new(SystemRuntime),
    }
    .connect(schema.scoped_url())
    .unwrap();
    store.transaction(&mut Scenario(scenario)).unwrap();
}
