//! Store fixtures for authenticated session route tests: the readers, two
//! projects that link one repository of the workspace's connected installation,
//! and the count of the stored agent records.

use chrono::{DateTime, Duration, Utc};
use diesel::{QueryDsl, RunQueryDsl};
use mkc_auth::runtime::hash;
use mkc_db::schema::agent_sessions::{
    agent_branches, agent_session_events, agent_session_messages, agent_sessions,
};
use mkc_domain::ids::{InstallationId, OrganizationId, ProjectId, RepositoryId};
use mkc_domain::values::{Plan, Role, Visibility};
use mkc_store_interface::error::Result;
use mkc_store_interface::github_identity::GitHubIdentity;
use mkc_store_interface::github_installation::Installation;
use mkc_store_interface::github_repository::Repository;
use mkc_store_interface::github_state::AccountKind;
use mkc_store_interface::grant::Grant;
use mkc_store_interface::member::Member;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::session::Session;
use mkc_store_interface::store::Queries;
use mkc_store_interface::user::User;
use uuid::Uuid;

use super::support::{Fixture, NOW, OTHER, PROJECT, Reader};

pub(crate) const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(100));
const INSTALLATION: InstallationId = InstallationId(Uuid::from_u128(301));
pub(super) const REPOSITORY: RepositoryId = RepositoryId(Uuid::from_u128(302));

pub(super) fn seed(queries: &mut dyn Queries) -> Result<()> {
    let now = NOW.parse::<DateTime<Utc>>().unwrap();
    queries.insert_organization(&Organization {
        id: WORKSPACE,
        name: "Agents".into(),
        slug: "agents".parse().unwrap(),
        version: 1,
        created_at: now,
        plan: Plan::Free,
    })?;
    queries.save_github_installation(&installation())?;
    queries.save_github_repository(&repository())?;
    for (id, slug) in [(PROJECT, "product"), (OTHER, "other")] {
        queries.insert_project(&workspace_project(id, slug))?;
        queries.link_github_project(id, REPOSITORY)?;
    }
    for reader in Reader::ALL {
        seed_reader(queries, reader, now)?;
    }
    Ok(())
}

/// A public project of the workspace on `mokly-ai/mokly`, with the config path
/// `{slug}.json`.
pub(super) fn workspace_project(id: ProjectId, slug: &str) -> Project {
    Project {
        id,
        organization_id: WORKSPACE,
        repository: "mokly-ai/mokly".into(),
        config_path: format!("{slug}.json"),
        slug: slug.parse().unwrap(),
        name: slug.into(),
        visibility: Visibility::Public,
        require_approval: false,
        automatic_builds: false,
        version: 1,
    }
}

/// The workspace's installation of the GitHub App, active and connected.
fn installation() -> Installation {
    Installation {
        id: INSTALLATION,
        github_id: 41,
        app_id: 123,
        organization_id: Some(WORKSPACE),
        account_id: 42,
        account_name: "mokly-ai".into(),
        account_kind: AccountKind::Organization,
        manage_url: "https://github.com/organizations/mokly-ai/settings/installations/41".into(),
        active: true,
        connected: true,
        updated_at: NOW.parse().unwrap(),
    }
}

/// The repository that the installation selects and both projects link.
pub(super) fn repository() -> Repository {
    Repository {
        id: REPOSITORY,
        installation_id: INSTALLATION,
        github_id: 43,
        full_name: "mokly-ai/mokly".into(),
        default_branch: "main".into(),
        private: false,
        active: true,
    }
}

/// Disconnect the installation as a workspace admin does, so that no seeded
/// project passes the repository access rule.
pub(crate) fn disconnect_installation(queries: &mut dyn Queries) -> Result<()> {
    queries.save_github_installation(&Installation {
        organization_id: None,
        connected: false,
        ..installation()
    })
}

/// The numbers of stored agent branches, sessions, messages and session events.
pub(super) fn stored(fixture: &Fixture) -> [i64; 4] {
    let mut db = fixture.connection();
    [
        agent_branches::table.count().get_result(&mut db).unwrap(),
        agent_sessions::table.count().get_result(&mut db).unwrap(),
        agent_session_messages::table
            .count()
            .get_result(&mut db)
            .unwrap(),
        agent_session_events::table
            .count()
            .get_result(&mut db)
            .unwrap(),
    ]
}

fn seed_reader(queries: &mut dyn Queries, reader: Reader, now: DateTime<Utc>) -> Result<()> {
    let email = format!("reader-{}@example.com", reader as u128);
    queries.insert_user(&User {
        id: reader.id(),
        email: email.clone(),
        name: reader.name().into(),
        created_at: now,
    })?;
    queries.insert_session(&Session {
        token_hash: hash(&reader.credential()),
        user_id: reader.id(),
        csrf_token: "session-csrf".into(),
        created_at: now,
        expires_at: now + Duration::days(1),
        last_seen_at: now,
    })?;
    if !matches!(reader, Reader::NoGitHub) {
        queries.save_github_identity(&GitHubIdentity {
            github_user_id: reader as i64 + 1,
            user_id: reader.id(),
            login: format!("Editor-{}", reader as u128 + 1),
            name: None,
            created_at: now,
        })?;
    }
    let role = match reader {
        Reader::Owner => Role::Owner,
        Reader::Admin => Role::Admin,
        Reader::Member | Reader::DirectMember | Reader::NoGitHub => Role::Member,
        Reader::Reviewer | Reader::DirectReviewer => Role::Reviewer,
        Reader::Outsider => return Ok(()),
    };
    if matches!(reader, Reader::DirectMember | Reader::DirectReviewer) {
        return queries.insert_grant(&Grant {
            id: Uuid::now_v7().into(),
            project_id: PROJECT,
            user_id: reader.id(),
            role,
            version: 1,
        });
    }
    queries.insert_member(&Member {
        id: Uuid::now_v7().into(),
        organization_id: WORKSPACE,
        user_id: Some(reader.id()),
        email,
        role,
        version: 1,
        expires_at: None,
    })
}
