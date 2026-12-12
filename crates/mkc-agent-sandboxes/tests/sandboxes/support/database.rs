//! A migrated scratch schema with two workspaces, and projects with their GitHub repositories.

use std::cell::{RefCell, RefMut};
use std::sync::Arc;

use diesel::{Connection, PgConnection};
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_domain::ids::{OrganizationId, ProjectId};
use mkc_domain::values::{Plan, Visibility};
use mkc_store_interface::error::Result;
use mkc_store_interface::github_installation::Installation;
use mkc_store_interface::github_repository::Repository;
use mkc_store_interface::github_state::AccountKind;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::{Callback, Queries, Store};
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

use super::clock::{PausedRuntime, base};

/// The workspace of the tests.
pub(crate) const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(10));
/// A second workspace.
pub(crate) const OTHER_WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(20));
/// The configuration path of every project.
pub(crate) const CONFIG_PATH: &str = "apps/web/mokly.config.json";

/// How a project reaches its repository on GitHub.
#[derive(Clone, Copy, Debug)]
pub(crate) enum GitHub {
    /// A selected repository on a connected, active installation of the project's workspace.
    Connected,
    /// The project has no linked repository.
    Unlinked,
    /// No installation selects the linked repository any more.
    NotSelected,
    /// GitHub suspended the installation.
    Suspended,
    /// The installation is not connected to Mokly.
    Disconnected,
    /// The installation is bound to the other workspace.
    Elsewhere,
}

/// The project of number `number`.
pub(crate) const fn project(number: u128) -> ProjectId {
    ProjectId(Uuid::from_u128(100 + number))
}

/// The GitHub installation ID of the project of number `number`.
pub(crate) const fn installation(number: u128) -> i64 {
    40 + number as i64
}

/// The GitHub repository ID of the project of number `number`.
pub(crate) const fn repository(number: u128) -> i64 {
    140 + number as i64
}

/// A migrated schema, its store and the paused runtime of one test.
pub(crate) struct Fixture {
    pub(crate) store: Arc<dyn Store>,
    pub(crate) runtime: Arc<PausedRuntime>,
    reader: RefCell<PgConnection>,
    _schema: ScratchSchema,
}

impl Fixture {
    /// The schema with the two workspaces and project 1 of the workspace on a connected
    /// repository. Both workspaces are on Free, whose pool includes 300 session minutes each
    /// month, because a Team workspace with no Editor seat has no sandbox time.
    pub(crate) fn new() -> Self {
        let schema = ScratchSchema::create("agent_sandbox_worker")
            .expect("the sandbox worker tests require Postgres");
        DieselMigrations.migrate(schema.scoped_url()).unwrap();
        let store = PgStoreFactory {
            runtime: Arc::new(SystemRuntime),
        }
        .connect(schema.scoped_url())
        .unwrap();
        let fixture = Self {
            store,
            runtime: Arc::new(PausedRuntime::new()),
            reader: RefCell::new(PgConnection::establish(schema.scoped_url()).unwrap()),
            _schema: schema,
        };
        fixture.write(|queries| {
            for (workspace, slug) in [(WORKSPACE, "acme"), (OTHER_WORKSPACE, "other")] {
                queries.insert_organization(&Organization {
                    id: workspace,
                    name: slug.into(),
                    slug: slug.parse().unwrap(),
                    version: 1,
                    created_at: base(),
                    plan: Plan::Free,
                })?;
            }
            Ok(())
        });
        fixture.project(WORKSPACE, 1, GitHub::Connected);
        fixture
    }

    /// The connection of the reads of the tests.
    pub(crate) fn connection(&self) -> RefMut<'_, PgConnection> {
        self.reader.borrow_mut()
    }

    /// Run `work` in one committed transaction and return its value.
    pub(crate) fn write<T>(&self, mut work: impl FnMut(&mut dyn Queries) -> Result<T>) -> T {
        let mut output = None;
        self.store
            .transaction(&mut Callback(&mut |queries| {
                output = Some(work(queries)?);
                Ok(())
            }))
            .unwrap();
        output.unwrap()
    }

    /// Seed project `number` of `workspace` and its GitHub repository.
    pub(crate) fn project(
        &self,
        workspace: OrganizationId,
        number: u128,
        github: GitHub,
    ) -> ProjectId {
        let id = project(number);
        let name = format!("web-{number}");
        let full_name = format!("acme/{name}");
        let installation = Installation {
            id: Uuid::from_u128(500 + number).into(),
            github_id: installation(number),
            app_id: 7,
            organization_id: Some(match github {
                GitHub::Elsewhere => OTHER_WORKSPACE,
                _ => workspace,
            }),
            account_id: 600 + number as i64,
            account_name: "acme".into(),
            account_kind: AccountKind::Organization,
            manage_url: "https://github.com/settings/installations/1".into(),
            active: !matches!(github, GitHub::Suspended),
            connected: !matches!(github, GitHub::Disconnected),
            updated_at: base(),
        };
        let repository = Repository {
            id: Uuid::from_u128(700 + number).into(),
            installation_id: installation.id,
            github_id: repository(number),
            full_name: full_name.clone(),
            default_branch: "main".into(),
            private: true,
            active: !matches!(github, GitHub::NotSelected),
        };
        self.write(|queries| {
            queries.insert_project(&Project {
                id,
                organization_id: workspace,
                name: name.clone(),
                slug: name.parse().unwrap(),
                repository: full_name.clone(),
                config_path: CONFIG_PATH.into(),
                visibility: Visibility::Private,
                require_approval: false,
                automatic_builds: false,
                version: 1,
            })?;
            queries.save_github_installation(&installation)?;
            queries.save_github_repository(&repository)?;
            if !matches!(github, GitHub::Unlinked) {
                queries.link_github_project(id, repository.id)?;
            }
            Ok(())
        });
        id
    }
}
