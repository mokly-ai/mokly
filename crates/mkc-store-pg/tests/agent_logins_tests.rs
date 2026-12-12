//! Agent login integrity and selection against the embedded Postgres schema.

#![allow(clippy::unwrap_used)]

use diesel::connection::SimpleConnection;
use diesel::result::{DatabaseErrorKind, Error as DatabaseError};
use mkc_store_interface::agent_logins::{AgentLogin, AgentLoginKind, TurnLogin};
use mkc_store_interface::error::Error;
use mkc_store_interface::store::Callback;
use uuid::Uuid;

#[path = "agent_logins/refusal_tests.rs"]
mod refusal_tests;
#[path = "agent_logins/sealed_read_tests.rs"]
mod sealed_read_tests;
#[path = "agent_logins/support.rs"]
mod support;

use support::{
    AGENT, Fixture, OTHER_USER, OTHER_WORKSPACE, PERSONAL, USER, WORKSPACE, WORKSPACE_OWNER,
    insert, replacement, write,
};

#[test]
fn replacing_removes_the_old_id_and_reconnecting_after_removal_uses_a_new_id() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let first = write(PERSONAL, 5, AgentLoginKind::ApiKey);
    fixture.edit(|queries| queries.save_agent_login(&first));
    let old = fixture.login(PERSONAL).unwrap();
    let replaced = replacement();
    fixture.edit(|queries| queries.save_agent_login(&replaced));
    assert_eq!(old.id, first.id);
    assert_eq!(old.kind, AgentLoginKind::ApiKey);
    fixture.assert_replacement(replaced.id);

    fixture.edit(|queries| {
        queries.delete_agent_login(PERSONAL, AGENT)?;
        queries.delete_agent_login(PERSONAL, AGENT)
    });
    assert_eq!(fixture.login(PERSONAL), None);
    let new = write(PERSONAL, 7, AgentLoginKind::ApiKey);
    fixture.edit(|queries| queries.save_agent_login(&new));
    assert_eq!(fixture.login(PERSONAL).unwrap().id, new.id);
}

#[test]
fn concurrent_first_connect_retries_and_keeps_its_reserved_login_id() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let first = write(PERSONAL, 5, AgentLoginKind::ApiKey);
    let reserved = replacement();
    let mut attempts = Vec::new();

    let outcome = fixture.store.transaction(&mut Callback(&mut |queries| {
        let existing_id = queries.agent_login(PERSONAL, AGENT)?.map(|login| login.id);
        if attempts.is_empty() {
            assert_eq!(existing_id, None);
            fixture.edit(|other| other.save_agent_login(&first));
        }
        let result = queries.save_agent_login(&reserved);
        let serialization_failure = matches!(&result, Err(Error::Internal(error)) if
            error.source_chain().any(|source| matches!(source.downcast_ref::<DatabaseError>(),
                Some(DatabaseError::DatabaseError(DatabaseErrorKind::SerializationFailure, _)))));
        attempts.push((existing_id, serialization_failure));
        result
    }));

    assert_eq!(
        attempts,
        [(None, true), (Some(first.id), false)],
        "the stale connect must retry after it sees the concurrent commit: {outcome:?}"
    );
    outcome.unwrap();
    fixture.assert_replacement(reserved.id);
}

#[test]
fn owner_deletion_cascades_only_to_its_own_login() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    fixture.edit(|queries| {
        queries.save_agent_login(&write(PERSONAL, 5, AgentLoginKind::ApiKey))?;
        queries.save_agent_login(&write(WORKSPACE_OWNER, 6, AgentLoginKind::ApiKey))
    });
    fixture.edit(|queries| queries.delete_user(USER));
    assert_eq!(fixture.login(PERSONAL), None);
    let workspace_login = fixture.login(WORKSPACE_OWNER).unwrap();
    assert_eq!(workspace_login.id, Uuid::from_u128(6));
    fixture.edit(|queries| queries.delete_organization(WORKSPACE));
    assert_eq!(fixture.login(WORKSPACE_OWNER), None);
}

#[test]
fn the_database_limits_each_owner_to_one_login_per_agent_and_workspace_kinds() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let connection = &mut fixture.connection();
    insert(connection, PERSONAL, 5, "claude", "subscription").unwrap();
    insert(connection, PERSONAL, 6, "codex", "api-key").unwrap();
    insert(connection, WORKSPACE_OWNER, 7, "claude", "endpoint").unwrap();

    assert!(matches!(
        insert(connection, PERSONAL, 8, "claude", "api-key"),
        Err(DatabaseError::DatabaseError(
            DatabaseErrorKind::UniqueViolation,
            _
        ))
    ));
    let error = insert(connection, WORKSPACE_OWNER, 9, "codex", "subscription").unwrap_err();
    assert!(matches!(
        error,
        DatabaseError::DatabaseError(DatabaseErrorKind::CheckViolation, detail)
            if detail.constraint_name() == Some("agent_logins_subscription_owner")
    ));
}

#[test]
fn metadata_reads_work_without_secret_columns_and_choose_only_the_turn_owners() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let personal = write(PERSONAL, 5, AgentLoginKind::Subscription);
    let workspace = write(WORKSPACE_OWNER, 6, AgentLoginKind::Endpoint);
    fixture.edit(|queries| {
        queries.save_agent_login(&personal)?;
        queries.save_agent_login(&workspace)
    });
    fixture
        .connection()
        .batch_execute(
            "ALTER TABLE agent_logins RENAME COLUMN secret TO hidden_secret;
             ALTER TABLE agent_logins RENAME COLUMN secret_key_id TO hidden_key_id;",
        )
        .unwrap();
    let [personal, workspace] = [personal, workspace].map(|login| AgentLogin {
        id: login.id,
        kind: login.kind,
        refused: false,
    });
    assert_eq!(fixture.login(PERSONAL), Some(personal));
    assert_eq!(fixture.login(WORKSPACE_OWNER), Some(workspace));
    fixture.read(|queries| {
        for (starter, workspace, expected) in [
            (USER, WORKSPACE, TurnLogin::Personal(personal)),
            (USER, OTHER_WORKSPACE, TurnLogin::Personal(personal)),
            (OTHER_USER, WORKSPACE, TurnLogin::Workspace(workspace)),
            (OTHER_USER, OTHER_WORKSPACE, TurnLogin::MoklyCredits),
        ] {
            let candidates = queries.turn_login_candidates(starter, workspace, AGENT)?;
            assert_eq!(candidates.select(), expected);
        }
        Ok(())
    });
}
