//! Migrate an existing login, check refusal constraints, and undo the migration.

#![allow(clippy::unwrap_used)]

use diesel::connection::SimpleConnection;
use diesel::prelude::*;
use diesel::result::{DatabaseErrorKind, Error};
use diesel::sql_types::{BigInt, Text};
use mkc_test_pg::scratch_schema::ScratchSchema;

const UP: &str = include_str!("../migrations/202612042313_agent_login_refusals/up.sql");
const DOWN: &str = include_str!("../migrations/202612042313_agent_login_refusals/down.sql");

#[derive(Debug, PartialEq, Eq, diesel::QueryableByName)]
struct Credential {
    #[diesel(sql_type = Text)]
    id: String,
    #[diesel(sql_type = Text)]
    key_id: String,
    #[diesel(sql_type = Text)]
    sealed: String,
}

#[derive(diesel::QueryableByName)]
struct Count {
    #[diesel(sql_type = BigInt)]
    count: i64,
}

#[test]
fn refusal_migration_preserves_existing_credentials_and_checks_the_mark() {
    let Some(schema) = ScratchSchema::create("agent_login_refusal_migration") else {
        return;
    };
    let connection = &mut PgConnection::establish(schema.scoped_url()).unwrap();
    for sql in [
        include_str!("../migrations/202609161100_platform/up.sql"),
        include_str!("../migrations/202612041523_agent_logins/up.sql"),
        "INSERT INTO users (id, email, name, created_at) VALUES
             ('00000000-0000-0000-0000-000000000001', 'login@example.test', 'Member',
              TIMESTAMPTZ '2026-12-04 00:00:00+00');
         INSERT INTO agent_logins
             (id, subject_kind, subject_id, agent, kind, secret_key_id, secret, created_at, updated_at)
         SELECT '00000000-0000-0000-0000-000000000002', 'user', id, 'claude',
                'api-key', 'test-key', decode('0102', 'hex'), created_at, created_at
         FROM users;",
    ] {
        connection.batch_execute(sql).unwrap();
    }
    let credential = stored_credential(connection);
    assert_eq!(credential.sealed, "0102");

    connection.batch_execute(UP).unwrap();
    let unmarked = diesel::sql_query(
        "SELECT count(*) AS count FROM agent_logins WHERE refused_at IS NULL AND refusal IS NULL",
    )
    .get_result::<Count>(connection)
    .unwrap();
    assert_eq!(unmarked.count, 1);
    for (assignment, constraint) in [
        ("refused_at = created_at", "agent_logins_refusal_pair"),
        ("refusal = 'unauthorized'", "agent_logins_refusal_pair"),
        (
            "refused_at = created_at, refusal = 'unknown'",
            "agent_logins_refusal_check",
        ),
    ] {
        let error = connection
            .batch_execute(&format!("UPDATE agent_logins SET {assignment}"))
            .unwrap_err();
        assert!(
            matches!(&error, Error::DatabaseError(DatabaseErrorKind::CheckViolation, detail)
                if detail.constraint_name() == Some(constraint)),
            "{assignment}: {error:?}"
        );
    }
    connection
        .batch_execute("UPDATE agent_logins SET refused_at = created_at, refusal = 'unauthorized'")
        .unwrap();

    connection.batch_execute(DOWN).unwrap();
    let columns = diesel::sql_query(
        "SELECT count(*) AS count FROM information_schema.columns
         WHERE table_schema = current_schema() AND table_name = 'agent_logins'
           AND column_name IN ('refused_at', 'refusal')",
    )
    .get_result::<Count>(connection)
    .unwrap();
    assert_eq!(columns.count, 0);
    assert_eq!(stored_credential(connection), credential);
}

fn stored_credential(connection: &mut PgConnection) -> Credential {
    diesel::sql_query(
        "SELECT id::text AS id, secret_key_id AS key_id, encode(secret, 'hex') AS sealed
         FROM agent_logins",
    )
    .get_result(connection)
    .unwrap()
}
