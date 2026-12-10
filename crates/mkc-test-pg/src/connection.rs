//! Connection and identifier handling shared by the Postgres fixtures.

use std::env;

use diesel::{Connection, PgConnection};

const DEFAULT_DATABASE_URL: &str = "postgres://postgres:postgres@localhost/mkc_test";

pub(super) fn connect(prefix: &str) -> Option<(String, PgConnection)> {
    let database_url =
        env::var("MKC_TEST_DATABASE_URL").unwrap_or_else(|_| DEFAULT_DATABASE_URL.to_owned());
    match PgConnection::establish(&database_url) {
        Ok(connection) => Some((database_url, connection)),
        Err(error) => {
            assert!(
                env::var_os("MKC_TEST_DATABASE_URL").is_none() && env::var_os("CI").is_none(),
                "Required Postgres integration database is unreachable: {error}"
            );
            eprintln!("SKIP {prefix}: Postgres is unreachable: {error}");
            None
        }
    }
}

pub(super) fn quoted_identifier(value: &str) -> String {
    format!("\"{}\"", value.replace('"', "\"\""))
}
