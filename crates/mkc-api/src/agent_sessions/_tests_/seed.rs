//! Store fixtures for authenticated session route tests.

use chrono::{DateTime, Duration, Utc};
use mkc_auth::runtime::hash;
use mkc_domain::ids::OrganizationId;
use mkc_domain::values::{Plan, Role, Visibility};
use mkc_store_interface::error::Result;
use mkc_store_interface::github_identity::GitHubIdentity;
use mkc_store_interface::grant::Grant;
use mkc_store_interface::member::Member;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::session::Session;
use mkc_store_interface::store::Queries;
use mkc_store_interface::user::User;
use uuid::Uuid;

use super::support::{NOW, OTHER, PROJECT, Reader};

pub(crate) const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(100));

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
    for (id, slug) in [(PROJECT, "product"), (OTHER, "other")] {
        queries.insert_project(&Project {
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
        })?;
    }
    for reader in Reader::ALL {
        seed_reader(queries, reader, now)?;
    }
    Ok(())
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
