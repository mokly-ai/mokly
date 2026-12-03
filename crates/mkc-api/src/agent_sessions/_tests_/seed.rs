//! Store fixtures for authenticated session route tests.

use chrono::{DateTime, Duration, Utc};
use mkc_auth::runtime::hash;
use mkc_domain::ids::OrganizationId;
use mkc_domain::values::{Plan, Role, Visibility};
use mkc_store_interface::error::Result;
use mkc_store_interface::grant::Grant;
use mkc_store_interface::member::Member;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::publication::{Publication, PublicationMetadata, PublicationState};
use mkc_store_interface::publication_changes::Changes;
use mkc_store_interface::session::Session;
use mkc_store_interface::store::Queries;
use mkc_store_interface::user::User;
use uuid::Uuid;

use super::support::{NOW, OTHER, OTHER_READY, PROJECT, READY, Reader, UPLOADING};

const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(100));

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
    for (id, project, ready) in [
        (READY, PROJECT, true),
        (UPLOADING, PROJECT, false),
        (OTHER_READY, OTHER, true),
    ] {
        queries.insert_publication(&Publication {
            id,
            project_id: project,
            build_id: None,
            build_failure_event_id: None,
            metadata: ready.then(|| PublicationMetadata {
                branch: "feat/review".into(),
                head_sha: "a".repeat(64),
                base_ref: None,
                base_sha: None,
                pull_request: None,
                config_path: "product.json".into(),
                exported_at: now,
            }),
            state: if ready {
                PublicationState::Ready
            } else {
                PublicationState::Uploading
            },
            failure: None,
            changes: ready.then_some(Changes::NoComparison),
            created_at: now,
            deadline: now + Duration::minutes(5),
            expired_at: None,
        })?;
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
    let role = match reader {
        Reader::Owner => Role::Owner,
        Reader::Admin => Role::Admin,
        Reader::Member | Reader::DirectMember => Role::Member,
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
