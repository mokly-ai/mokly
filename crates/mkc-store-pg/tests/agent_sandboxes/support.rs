//! Isolated Postgres workspaces, agent branches and sessions for the sandbox record tests.

use std::sync::Arc;

use chrono::{DateTime, TimeDelta, Utc};
use diesel::prelude::*;
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_domain::ids::{OrganizationId, ProjectId};
use mkc_domain::values::{Plan, SessionAgent, Visibility};
use mkc_store_interface::agent_sandboxes::NewBranchSandbox;
use mkc_store_interface::agent_sessions::{AgentBranch, SessionActor, SessionStart};
use mkc_store_interface::error::Result;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::{Callback, Queries, Store};
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

pub(super) const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(100));
pub(super) const OTHER_WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(110));
pub(super) const PROJECT: ProjectId = ProjectId(Uuid::from_u128(101));
pub(super) const OTHER_PROJECT: ProjectId = ProjectId(Uuid::from_u128(111));

/// A seeded agent branch: its ID, its name and the ID of its first session.
#[derive(Clone, Copy)]
pub(super) struct Seeded {
    pub(super) id: Uuid,
    pub(super) name: &'static str,
    pub(super) session: Uuid,
}

/// Branches 1 to 6 of the project, and branch 7 of the other workspace's project.
pub(super) const fn branch(number: u128) -> Seeded {
    let name = match number {
        1 => "starter/one",
        2 => "starter/two",
        3 => "starter/three",
        4 => "starter/four",
        5 => "starter/five",
        6 => "starter/six",
        _ => "starter/elsewhere",
    };
    Seeded {
        id: Uuid::from_u128(200 + number),
        name,
        session: Uuid::from_u128(300 + number),
    }
}

/// A second session of branch 1.
pub(super) const SECOND_SESSION: Uuid = Uuid::from_u128(320);

pub(super) fn time(seconds: i64) -> DateTime<Utc> {
    DateTime::from_timestamp(1_700_000_000 + seconds, 0).unwrap()
}

pub(super) fn millis(milliseconds: i64) -> DateTime<Utc> {
    time(0) + TimeDelta::milliseconds(milliseconds)
}

pub(super) fn starter() -> SessionActor {
    SessionActor {
        id: Uuid::from_u128(1).into(),
        name: "Starter".into(),
    }
}

/// A new record `number` of `branch` at `at`: its operation, job and interval IDs follow from
/// `number`.
pub(super) fn new_sandbox(number: u128, branch: Seeded, at: DateTime<Utc>) -> NewBranchSandbox {
    NewBranchSandbox {
        id: Uuid::from_u128(1000 + number),
        project_id: if branch.id == self::branch(7).id {
            OTHER_PROJECT
        } else {
            PROJECT
        },
        agent_branch_id: branch.id,
        restart: false,
        trigger_session_id: branch.session,
        operation_id: Uuid::from_u128(2000 + number),
        job_id: Uuid::from_u128(3000 + number),
        interval_id: Uuid::from_u128(4000 + number),
        at,
    }
}

/// A scratch schema with the seeded workspaces, branches and sessions.
pub(super) struct Database {
    pub(super) store: Arc<dyn Store>,
    pub(super) schema: ScratchSchema,
}

impl Database {
    pub(super) fn connection(&self) -> PgConnection {
        PgConnection::establish(self.schema.scoped_url()).unwrap()
    }

    /// Run `work` in one committed transaction and return its value.
    pub(super) fn write<T>(&self, mut work: impl FnMut(&mut dyn Queries) -> Result<T>) -> T {
        let mut output = None;
        self.store
            .transaction(&mut Callback(&mut |queries| {
                output = Some(work(queries)?);
                Ok(())
            }))
            .unwrap();
        output.unwrap()
    }
}

pub(super) fn database() -> Database {
    let schema =
        ScratchSchema::create("agent_sandboxes").expect("the sandbox store tests require Postgres");
    DieselMigrations.migrate(schema.scoped_url()).unwrap();
    let store = PgStoreFactory {
        runtime: Arc::new(SystemRuntime),
    }
    .connect(schema.scoped_url())
    .unwrap();
    let database = Database { store, schema };
    database.write(seed);
    database
}

fn seed(queries: &mut dyn Queries) -> Result<()> {
    for (workspace, project, slug) in [
        (WORKSPACE, PROJECT, "sandboxes"),
        (OTHER_WORKSPACE, OTHER_PROJECT, "elsewhere"),
    ] {
        queries.insert_organization(&Organization {
            id: workspace,
            name: slug.into(),
            slug: slug.parse().unwrap(),
            version: 1,
            created_at: time(0),
            plan: Plan::Team,
        })?;
        queries.insert_project(&Project {
            id: project,
            organization_id: workspace,
            name: slug.into(),
            slug: slug.parse().unwrap(),
            repository: "mokly-ai/mokly".into(),
            config_path: "mokly.config.json".into(),
            visibility: Visibility::Private,
            require_approval: false,
            automatic_builds: false,
            version: 1,
        })?;
    }
    for number in 1..=7 {
        let seeded = branch(number);
        let project_id = if number == 7 { OTHER_PROJECT } else { PROJECT };
        queries.insert_agent_branch(&AgentBranch {
            id: seeded.id,
            project_id,
            name: seeded.name.into(),
            start_branch: "main".into(),
            creator: starter(),
            created_at: time(0),
        })?;
        queries.insert_agent_session(&SessionStart {
            id: seeded.session,
            project_id,
            agent_branch_id: seeded.id,
            agent: SessionAgent::Claude,
            starter: starter(),
            created_at: time(0),
        })?;
    }
    queries.insert_agent_session(&SessionStart {
        id: SECOND_SESSION,
        project_id: PROJECT,
        agent_branch_id: branch(1).id,
        agent: SessionAgent::Claude,
        starter: starter(),
        created_at: time(0),
    })
}
