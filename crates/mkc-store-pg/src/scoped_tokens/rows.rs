//! Private row mappings of the turns' scoped tokens.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{self, Bytea, Integer, Nullable, Text, Timestamptz};
use mkc_db::schema::agent_turn_github_tokens::agent_turn_github_tokens;
use mkc_domain::ids::ProjectId;
use mkc_store_interface::error::{Error, Result};
use mkc_store_interface::scoped_tokens::{ClaimedScopedToken, KeptScopedToken, RunningTurn};
use uuid::Uuid;

/// A joined row that the schema rules out.
#[derive(Debug, thiserror::Error)]
enum RowFailure {
    /// The join gave a kept token's ID with no sealed token.
    #[error("[mkc-store-pg/scoped_tokens] a kept scoped token has no sealed token")]
    MissingSecret,
}

/// A running turn with the columns of its kept token, which are all null
/// when it keeps none.
#[derive(QueryableByName)]
pub(super) struct RunningTurnRow {
    #[diesel(sql_type = sql_types::Uuid)]
    id: Uuid,
    #[diesel(sql_type = Text)]
    login_id: String,
    #[diesel(sql_type = sql_types::Uuid)]
    project_id: Uuid,
    #[diesel(sql_type = Nullable<sql_types::Uuid>)]
    github_grant_id: Option<Uuid>,
    #[diesel(sql_type = Nullable<sql_types::Uuid>)]
    kept_id: Option<Uuid>,
    #[diesel(sql_type = Nullable<Text>)]
    kept_secret_key_id: Option<String>,
    #[diesel(sql_type = Nullable<Bytea>)]
    kept_secret: Option<Vec<u8>>,
    #[diesel(sql_type = Nullable<Text>)]
    kept_user_token_digest: Option<String>,
    #[diesel(sql_type = Nullable<Timestamptz>)]
    kept_expires_at: Option<DateTime<Utc>>,
}

impl RunningTurnRow {
    pub(super) fn dto(self) -> Result<RunningTurn> {
        let kept = match self.kept_id {
            None => None,
            Some(id) => Some(kept(
                id,
                self.kept_secret_key_id,
                self.kept_secret,
                self.kept_user_token_digest,
                self.kept_expires_at,
            )?),
        };
        Ok(RunningTurn {
            id: self.id,
            login_id: self.login_id,
            project_id: ProjectId(self.project_id),
            github_grant_id: self.github_grant_id,
            kept,
        })
    }
}

/// The kept token of a turn, as the keep write reads it.
#[derive(Queryable, Selectable)]
#[diesel(table_name = agent_turn_github_tokens)]
pub(super) struct KeptRow {
    id: Uuid,
    secret_key_id: String,
    secret: Vec<u8>,
    user_token_digest: String,
    expires_at: Option<DateTime<Utc>>,
}

impl KeptRow {
    pub(super) fn dto(self) -> KeptScopedToken {
        KeptScopedToken {
            id: self.id,
            secret_key_id: self.secret_key_id,
            secret: self.secret,
            user_token_digest: self.user_token_digest,
            expires_at: self.expires_at,
        }
    }
}

/// A kept token from the nullable columns of the running turn's join; a
/// token row always has its sealed token.
fn kept(
    id: Uuid,
    secret_key_id: Option<String>,
    secret: Option<Vec<u8>>,
    user_token_digest: Option<String>,
    expires_at: Option<DateTime<Utc>>,
) -> Result<KeptScopedToken> {
    let (Some(secret_key_id), Some(secret), Some(user_token_digest)) =
        (secret_key_id, secret, user_token_digest)
    else {
        return Err(Error::internal(RowFailure::MissingSecret));
    };
    Ok(KeptScopedToken {
        id,
        secret_key_id,
        secret,
        user_token_digest,
        expires_at,
    })
}

/// A token that the claim moved.
#[derive(QueryableByName)]
pub(super) struct ClaimRow {
    #[diesel(sql_type = sql_types::Uuid)]
    id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    turn_id: Uuid,
    #[diesel(sql_type = Text)]
    secret_key_id: String,
    #[diesel(sql_type = Bytea)]
    secret: Vec<u8>,
    #[diesel(sql_type = Nullable<Timestamptz>)]
    expires_at: Option<DateTime<Utc>>,
    #[diesel(sql_type = Timestamptz)]
    created_at: DateTime<Utc>,
    #[diesel(sql_type = Integer)]
    revoke_attempts: i32,
}

impl ClaimRow {
    pub(super) fn dto(self) -> ClaimedScopedToken {
        ClaimedScopedToken {
            id: self.id,
            turn_id: self.turn_id,
            secret_key_id: self.secret_key_id,
            secret: self.secret,
            expires_at: self.expires_at,
            created_at: self.created_at,
            revoke_attempts: self.revoke_attempts,
        }
    }
}
