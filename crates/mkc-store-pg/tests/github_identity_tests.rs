//! The GitHub identity row against Postgres: each save replaces the display name.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use chrono::{DateTime, Utc};
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_domain::ids::UserId;
use mkc_store_interface::github_identity::GitHubIdentity;
use mkc_store_interface::store::{Callback, Queries, Store};
use mkc_store_interface::user::User;
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

const MEMBER: UserId = UserId(Uuid::from_u128(7));

fn linked_at() -> DateTime<Utc> {
    "2026-12-08T12:00:00Z".parse().unwrap()
}

fn identity(name: Option<&str>) -> GitHubIdentity {
    GitHubIdentity {
        github_user_id: 583_231,
        user_id: MEMBER,
        login: "octocat".into(),
        name: name.map(Into::into),
        created_at: linked_at(),
    }
}

fn save(store: &dyn Store, identity: &GitHubIdentity) {
    let mut save = |queries: &mut dyn Queries| queries.save_github_identity(identity);
    store.transaction(&mut Callback(&mut save)).unwrap();
}

/// The login and the display name of the member's stored identity.
fn read(store: &dyn Store) -> (String, Option<String>) {
    let mut stored = None;
    let mut read = |queries: &mut dyn Queries| {
        stored = queries.user_github_identity(MEMBER)?;
        Ok(())
    };
    store.read(&mut Callback(&mut read)).unwrap();
    let stored = stored.unwrap();
    (stored.login, stored.name)
}

#[test]
fn a_save_with_no_display_name_clears_the_stored_name() {
    let Some(schema) = ScratchSchema::create("github_identity_store") else {
        return;
    };
    DieselMigrations.migrate(schema.scoped_url()).unwrap();
    let store = PgStoreFactory {
        runtime: Arc::new(SystemRuntime),
    }
    .connect(schema.scoped_url())
    .unwrap();
    let mut member = |queries: &mut dyn Queries| {
        queries.insert_user(&User {
            id: MEMBER,
            email: "octocat@example.com".into(),
            name: "Octocat".into(),
            created_at: linked_at(),
        })
    };
    store.transaction(&mut Callback(&mut member)).unwrap();

    save(store.as_ref(), &identity(Some("monalisa octocat")));

    assert_eq!(
        read(store.as_ref()),
        ("octocat".to_owned(), Some("monalisa octocat".to_owned()))
    );
    save(store.as_ref(), &identity(None));
    assert_eq!(read(store.as_ref()), ("octocat".to_owned(), None));
}
