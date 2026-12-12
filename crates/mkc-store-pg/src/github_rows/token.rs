//! Private Diesel row mapping for github_user_tokens.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::github_identity::github_user_tokens;
use mkc_store_interface::github_token::StoredGitHubToken;
use uuid::Uuid;

/// The columns of a grant that its readers need.
#[derive(Queryable, Selectable)]
#[diesel(table_name = github_user_tokens)]
pub(crate) struct Row {
    id: Uuid,
    user_id: Uuid,
    github_user_id: i64,
    secret_key_id: String,
    secret: Vec<u8>,
    refused_at: Option<DateTime<Utc>>,
    lease_holder: Option<Uuid>,
}

impl Row {
    pub(crate) fn dto(self) -> StoredGitHubToken {
        StoredGitHubToken {
            id: self.id,
            user_id: self.user_id.into(),
            github_user_id: self.github_user_id,
            secret_key_id: self.secret_key_id,
            secret: self.secret,
            refused: self.refused_at.is_some(),
            lease_holder: self.lease_holder,
        }
    }
}
