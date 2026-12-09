//! Scratch-schema scenarios and record builders for the operator reads.

use std::sync::Arc;

use chrono::{DateTime, Duration, Utc};
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_domain::ids::{OrganizationId, ProjectId, RepositoryId, UserId};
use mkc_domain::values::{Plan, Role, Visibility};
use mkc_store_interface::error::Result;
use mkc_store_interface::github_installation::Installation;
use mkc_store_interface::github_repository::Repository;
use mkc_store_interface::github_state::AccountKind;
use mkc_store_interface::member::Member;
use mkc_store_interface::operator::WorkspaceSummary;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::{Decision, Queries, Store, Transaction};
use mkc_store_interface::user::User;
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

/// A fixed instant `seconds` after the scenario epoch.
pub(super) fn time(seconds: i64) -> DateTime<Utc> {
    DateTime::from_timestamp(1_700_000_000, 0).unwrap() + Duration::seconds(seconds)
}

struct Scenario<'a>(&'a mut dyn FnMut(&mut dyn Queries) -> Result<()>);

impl Transaction for Scenario<'_> {
    fn run(&mut self, queries: &mut dyn Queries) -> Result<Decision> {
        (self.0)(queries)?;
        Ok(Decision::Rollback)
    }
}

/// Run one scenario in its own migrated schema, so the lists hold only its records.
pub(super) fn run(scenario: &mut dyn FnMut(&mut dyn Queries) -> Result<()>) {
    let Some((_schema, store)) = database() else {
        return;
    };
    store.transaction(&mut Scenario(scenario)).unwrap();
}

/// A migrated scratch schema and a store over it. The schema is dropped with the
/// returned value.
pub(super) fn database() -> Option<(ScratchSchema, Arc<dyn Store>)> {
    let schema = ScratchSchema::create("operator")?;
    DieselMigrations.migrate(schema.scoped_url()).unwrap();
    let store = PgStoreFactory {
        runtime: Arc::new(runtime::SystemRuntime),
    }
    .connect(schema.scoped_url())
    .unwrap();
    Some((schema, store))
}

/// Insert account `id` created at `seconds`.
pub(super) fn user(
    queries: &mut dyn Queries,
    id: u128,
    email: &str,
    seconds: i64,
) -> Result<UserId> {
    let id = UserId(Uuid::from_u128(id));
    queries.insert_user(&User {
        id,
        email: email.into(),
        name: "Person".into(),
        created_at: time(seconds),
    })?;
    Ok(id)
}

/// Insert a workspace on Free created at `seconds`.
pub(super) fn workspace(
    queries: &mut dyn Queries,
    name: &str,
    slug: &str,
    seconds: i64,
) -> Result<Organization> {
    workspace_on(queries, Plan::Free, name, slug, seconds)
}

/// Insert a workspace on `plan` created at `seconds`.
pub(super) fn workspace_on(
    queries: &mut dyn Queries,
    plan: Plan,
    name: &str,
    slug: &str,
    seconds: i64,
) -> Result<Organization> {
    let workspace = Organization {
        id: OrganizationId(Uuid::now_v7()),
        name: name.into(),
        slug: slug.parse().unwrap(),
        version: 1,
        created_at: time(seconds),
        plan,
    };
    queries.insert_organization(&workspace)?;
    Ok(workspace)
}

/// The identity of a workspace, as the operator rows name it.
pub(super) fn summary(workspace: &Organization) -> WorkspaceSummary {
    WorkspaceSummary {
        id: workspace.id,
        name: workspace.name.clone(),
        slug: workspace.slug.clone(),
        plan: workspace.plan,
    }
}

/// Make an account an accepted member of a workspace.
pub(super) fn member(
    queries: &mut dyn Queries,
    workspace: OrganizationId,
    user: UserId,
    role: Role,
) -> Result<()> {
    queries.insert_member(&Member {
        id: Uuid::now_v7().into(),
        organization_id: workspace,
        user_id: Some(user),
        email: format!("member-{}@example.com", user.0),
        role,
        version: 1,
        expires_at: None,
    })
}

/// Invite an address that has not accepted yet.
pub(super) fn invitation(
    queries: &mut dyn Queries,
    workspace: OrganizationId,
    email: &str,
) -> Result<()> {
    queries.insert_member(&Member {
        id: Uuid::now_v7().into(),
        organization_id: workspace,
        user_id: None,
        email: email.into(),
        role: Role::Member,
        version: 1,
        expires_at: Some(time(86_400)),
    })
}

/// Insert a public project of a workspace.
pub(super) fn project(
    queries: &mut dyn Queries,
    workspace: OrganizationId,
    name: &str,
) -> Result<ProjectId> {
    let id = ProjectId(Uuid::now_v7());
    queries.insert_project(&Project {
        id,
        organization_id: workspace,
        name: name.into(),
        slug: format!("p-{}", id.0.simple()).parse().unwrap(),
        repository: format!("mokly-ai/{name}"),
        config_path: "mokly.config.json".into(),
        visibility: Visibility::Public,
        require_approval: false,
        automatic_builds: false,
        version: 1,
    })?;
    Ok(id)
}

/// Bind a GitHub repository, which a scheduled build names.
pub(super) fn repository(queries: &mut dyn Queries) -> Result<RepositoryId> {
    let installation = Installation {
        id: Uuid::now_v7().into(),
        github_id: 41,
        app_id: 1,
        organization_id: None,
        account_id: 1,
        account_name: "mokly-ai".into(),
        account_kind: AccountKind::Organization,
        manage_url: "https://github.com/settings/installations/41".into(),
        active: true,
        connected: false,
        updated_at: time(0),
    };
    queries.save_github_installation(&installation)?;
    let repository = Repository {
        id: Uuid::now_v7().into(),
        installation_id: installation.id,
        github_id: 42,
        full_name: "mokly-ai/mokly".into(),
        default_branch: "main".into(),
        private: false,
        active: true,
    };
    queries.save_github_repository(&repository)?;
    Ok(repository.id)
}
