//! Upgrade and rollback preserve the existing publishing credentials.

#![allow(clippy::unwrap_used)]

use diesel::connection::SimpleConnection;
use diesel::prelude::*;
use mkc_test_pg::scratch_schema::ScratchSchema;

#[test]
fn existing_project_credentials_survive_upgrade_and_rollback() {
    let Some(schema) = ScratchSchema::create("api_keys_migration") else {
        return;
    };
    let mut connection = PgConnection::establish(schema.scoped_url()).unwrap();
    connection
        .batch_execute(include_str!("../migrations/202609161100_platform/up.sql"))
        .unwrap();
    connection.batch_execute("
        INSERT INTO organizations (id, name, version, created_at)
        VALUES ('00000000-0000-0000-0000-000000000001', 'Workspace', 1, '2026-10-01T00:00:00Z');
        INSERT INTO projects (id, organization_id, name, repository, config_path, visibility, version)
        VALUES ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001',
                'Project', 'acme/project', 'mokly.config.json', 'public', 1);
        INSERT INTO project_tokens VALUES
          ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000002',
            'CI', 'mkc_00000000', repeat('0', 64), '2026-10-01T00:00:00Z', '2026-10-02T00:00:00Z', NULL),
          ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000002',
            'Retired CI', 'mkc_11111111', repeat('1', 64), '2026-10-01T00:00:00Z', NULL, '2026-10-03T00:00:00Z');
        CREATE TEMP TABLE original_tokens AS SELECT * FROM project_tokens;
    ").unwrap();
    connection
        .batch_execute(include_str!("../migrations/202612111530_api_keys/up.sql"))
        .unwrap();
    assert_eq!(
        count(
            &mut connection,
            "SELECT count(*) FROM api_keys WHERE user_id IS NULL
        AND project_ids IS NULL AND scopes = ARRAY['publish'] AND expires_at IS NULL"
        ),
        2
    );
    assert_eq!(
        count(
            &mut connection,
            "SELECT count(*) FROM api_keys JOIN original_tokens
        USING (id, project_id, name, prefix, token_hash, created_at)
        WHERE api_keys.last_used_at IS NOT DISTINCT FROM original_tokens.last_used_at
          AND api_keys.revoked_at IS NOT DISTINCT FROM original_tokens.revoked_at"
        ),
        2
    );
    assert_eq!(
        count(
            &mut connection,
            "SELECT count(*) FROM pg_tables WHERE
        schemaname = current_schema() AND tablename = 'project_tokens'"
        ),
        0
    );
    connection
        .batch_execute(include_str!("../migrations/202612111530_api_keys/down.sql"))
        .unwrap();
    assert_eq!(
        count(
            &mut connection,
            "SELECT count(*) FROM (
        (SELECT * FROM original_tokens EXCEPT SELECT * FROM project_tokens)
        UNION ALL (SELECT * FROM project_tokens EXCEPT SELECT * FROM original_tokens)
    ) AS differences"
        ),
        0
    );
    assert_eq!(
        count(
            &mut connection,
            "SELECT count(*) FROM pg_tables WHERE
        schemaname = current_schema() AND tablename = 'api_keys'"
        ),
        0
    );
}

#[derive(QueryableByName)]
struct Count {
    #[diesel(sql_type = diesel::sql_types::BigInt)]
    count: i64,
}

fn count(connection: &mut PgConnection, query: &str) -> i64 {
    diesel::sql_query(query)
        .get_result::<Count>(connection)
        .unwrap()
        .count
}
