//! Diesel queries for one-use connect code digests.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::connect::connect_codes;
use mkc_store_interface::connect_code::{ConnectCode, ConnectCodes};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

#[derive(Queryable, Selectable, Insertable)]
#[diesel(table_name = connect_codes)]
struct Row {
    code_hash: String,
    sandbox_id: Uuid,
    project_id: Uuid,
    branch: String,
    created_at: DateTime<Utc>,
    expires_at: DateTime<Utc>,
    used_at: Option<DateTime<Utc>>,
}

impl From<Row> for ConnectCode {
    fn from(row: Row) -> Self {
        Self {
            code_hash: row.code_hash,
            sandbox_id: row.sandbox_id,
            project_id: row.project_id.into(),
            branch: row.branch,
            created_at: row.created_at,
            expires_at: row.expires_at,
            used_at: row.used_at,
        }
    }
}

impl ConnectCodes for PgQueries<'_> {
    fn insert_connect_code(&mut self, value: &ConnectCode) -> Result<()> {
        diesel::insert_into(connect_codes::table)
            .values(Row {
                code_hash: value.code_hash.clone(),
                sandbox_id: value.sandbox_id,
                project_id: value.project_id.0,
                branch: value.branch.clone(),
                created_at: value.created_at,
                expires_at: value.expires_at,
                used_at: value.used_at,
            })
            .execute(self.connection)
            .context("insert connect code")?;
        Ok(())
    }

    fn connect_code(&mut self, code_hash: &str) -> Result<Option<ConnectCode>> {
        Ok(connect_codes::table
            .find(code_hash)
            .for_update()
            .select(Row::as_select())
            .first(self.connection)
            .optional()
            .context("lock connect code")?
            .map(ConnectCode::from))
    }

    fn consume_connect_code(&mut self, code_hash: &str, now: DateTime<Utc>) -> Result<bool> {
        let changed = diesel::update(
            connect_codes::table
                .find(code_hash)
                .filter(connect_codes::used_at.is_null())
                .filter(connect_codes::expires_at.gt(now)),
        )
        .set(connect_codes::used_at.eq(now))
        .execute(self.connection)
        .context("consume connect code")?;
        Ok(changed == 1)
    }
}
