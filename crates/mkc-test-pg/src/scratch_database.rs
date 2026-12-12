//! A disposable Postgres database for tests that need their own public schema.

use diesel::dsl::sql;
use diesel::sql_types::Text;
use diesel::{Connection, PgConnection, RunQueryDsl, select};
use url::Url;
use uuid::Uuid;

use crate::connection::{connect, quoted_identifier};

/// An isolated database with a verified connection URL.
pub struct ScratchDatabase {
    admin_url: String,
    name: String,
    url: String,
}

impl ScratchDatabase {
    /// Create a database or skip an unconfigured, unreachable Postgres server.
    pub fn create(prefix: &str) -> Option<Self> {
        let (admin_url, mut admin) = connect(prefix)?;
        let name = format!("{prefix}_{}", Uuid::now_v7().simple());
        let url = Url::parse(&admin_url);
        assert!(url.is_ok(), "Invalid Postgres integration database URL");
        let Ok(mut url) = url else {
            return None;
        };
        url.set_path(&name);
        let identifier = quoted_identifier(&name);
        let creation =
            diesel::sql_query(format!("CREATE DATABASE {identifier} TEMPLATE template0"))
                .execute(&mut admin);
        assert!(creation.is_ok(), "Could not create {name}: {creation:?}");
        let database = Self {
            admin_url,
            name,
            url: url.into(),
        };
        let actual = PgConnection::establish(database.url()).map(|mut connection| {
            select(sql::<Text>("current_database()::text")).get_result::<String>(&mut connection)
        });
        assert_eq!(
            actual.as_ref().ok().and_then(|name| name.as_deref().ok()),
            Some(database.name.as_str()),
            "Scoped Postgres connection did not select the scratch database: {actual:?}"
        );
        Some(database)
    }

    /// Connection URL of this isolated database.
    pub fn url(&self) -> &str {
        &self.url
    }
}

impl Drop for ScratchDatabase {
    fn drop(&mut self) {
        let result = PgConnection::establish(&self.admin_url).map(|mut admin| {
            let identifier = quoted_identifier(&self.name);
            diesel::sql_query(format!("DROP DATABASE {identifier} WITH (FORCE)"))
                .execute(&mut admin)
        });
        if !matches!(result, Ok(Ok(_))) {
            eprintln!("Could not drop scratch database {}: {result:?}", self.name);
        }
    }
}
