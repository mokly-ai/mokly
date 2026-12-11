//! Postgres API key owner, timestamp and scope persistence.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use chrono::{DateTime, Duration, Utc};
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_domain::ids::{ProjectId, UserId};
use mkc_domain::values::{Plan, Visibility};
use mkc_store_interface::api_key::{ApiKey, KeyOwner};
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::scopes::Scope;
use mkc_store_interface::store::Callback;
use mkc_store_interface::user::User;
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

const USER: UserId = UserId(Uuid::from_u128(1));
const PROJECT: ProjectId = ProjectId(Uuid::from_u128(2));

#[test]
fn keys_keep_their_owner_scope_and_activity_across_transactions() {
    let Some(schema) = ScratchSchema::create("api_keys") else {
        return;
    };
    let now: DateTime<Utc> = "2026-12-11T15:30:00Z".parse().unwrap();
    DieselMigrations.migrate(schema.scoped_url()).unwrap();
    let store = PgStoreFactory {
        runtime: Arc::new(SystemRuntime),
    }
    .connect(schema.scoped_url())
    .unwrap();
    let workspace = Organization {
        id: Uuid::from_u128(3).into(),
        name: "Test".into(),
        slug: "test".parse().unwrap(),
        version: 1,
        created_at: now,
        plan: Plan::Free,
    };
    let project = Project {
        id: PROJECT,
        organization_id: workspace.id,
        name: "Project".into(),
        slug: "project".parse().unwrap(),
        repository: "acme/project".into(),
        config_path: "mokly.config.json".into(),
        visibility: Visibility::Public,
        require_approval: false,
        automatic_builds: false,
        version: 1,
    };
    let personal = ApiKey {
        id: Uuid::from_u128(4).into(),
        owner: KeyOwner::Personal(USER),
        name: "Personal".into(),
        prefix: "mkc_00000000".into(),
        token_hash: "0".repeat(64),
        scopes: [Scope::ProjectsRead, Scope::Publish].into_iter().collect(),
        project_ids: Some(vec![PROJECT]),
        expires_at: Some(now + Duration::days(30)),
        created_at: now,
        last_used_at: None,
        revoked_at: None,
    };
    let ci = ApiKey {
        id: Uuid::from_u128(5).into(),
        owner: KeyOwner::Project(PROJECT),
        name: "CI".into(),
        prefix: "mkc_11111111".into(),
        token_hash: "1".repeat(64),
        scopes: [Scope::Publish].into_iter().collect(),
        project_ids: None,
        expires_at: None,
        ..personal.clone()
    };
    store
        .transaction(&mut Callback(&mut |queries| {
            queries.insert_user(&User {
                id: USER,
                email: "person@example.com".into(),
                name: "Person".into(),
                created_at: now,
            })?;
            queries.insert_organization(&workspace)?;
            queries.insert_project(&project)?;
            queries.insert_api_key(&personal)?;
            queries.insert_api_key(&ci)
        }))
        .unwrap();
    store
        .transaction(&mut Callback(&mut |queries| {
            let key = queries.api_key_by_hash(&personal.token_hash)?.unwrap();
            assert_eq!(key.owner, KeyOwner::Personal(USER));
            assert_eq!(key.project_ids, Some(vec![PROJECT]));
            assert_eq!(
                key.scopes.iter().collect::<Vec<_>>(),
                [Scope::ProjectsRead, Scope::Publish]
            );
            assert_eq!(key.expires_at, Some(now + Duration::days(30)));
            let listed = queries.api_keys(KeyOwner::Project(PROJECT))?;
            assert_eq!(listed.iter().map(|key| key.id).collect::<Vec<_>>(), [ci.id]);
            queries.touch_api_key(ci.id, now, now)?;
            queries.touch_api_key(
                ci.id,
                now + Duration::minutes(4),
                now - Duration::minutes(1),
            )?;
            assert!(!queries.revoke_api_key(personal.owner, ci.id, now)?);
            assert!(queries.revoke_api_key(ci.owner, ci.id, now)?);
            assert!(queries.revoke_api_key(ci.owner, ci.id, now + Duration::minutes(1))?);
            Ok(())
        }))
        .unwrap();
    store
        .transaction(&mut Callback(&mut |queries| {
            let key = queries.api_key(ci.id)?.unwrap();
            assert_eq!(key.revoked_at, Some(now));
            assert_eq!(key.last_used_at, Some(now));
            assert_eq!(key.expires_at, None);
            queries.delete_project(PROJECT)?;
            assert!(queries.api_key(ci.id)?.is_none());
            assert_eq!(
                queries.api_key(personal.id)?.unwrap().project_ids,
                Some(vec![PROJECT])
            );
            Ok(())
        }))
        .unwrap();
}
