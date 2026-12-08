//! Agent session fixtures isolated by transaction and Postgres schema.

use std::sync::Arc;

use chrono::{DateTime, Utc};
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_domain::ids::ProjectId;
use mkc_domain::values::{Plan, Visibility};
use mkc_store_interface::error::Result;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::{Decision, Queries, Transaction};
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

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
