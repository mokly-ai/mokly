//! Sign one turn token for each turn and record the turn's row.

use chrono::{DateTime, TimeDelta, Utc};
use ed25519_dalek::SigningKey;
use mkc_domain::ids::UserId;
use mkc_domain::values::{AgentEffort, AgentModel};
use mkc_store_interface::agent_logins::{AgentLoginKind, TurnLogin};
use mkc_store_interface::agent_turns::NewAgentTurn;
use mkc_store_interface::error::{Error, Result};
use mkc_store_interface::store::Queries;
use runner_protocol::credentials::{LoginKind, TurnCredential};
use runner_protocol::ids::TurnId;
use runner_protocol::turns::Agent;
use runner_protocol::wire::Timestamp;
use runner_sidecar::token::{Claims, sign};
use uuid::Uuid;

use super::keys::TurnSigningKey;
use super::mokly_keys::MOKLY_CLAUDE_LOGIN_ID;
use super::token_digest::token_digest;

/// The lifetime of a turn token: the 2-hour cap of a turn and 10 minutes.
const TURN_TOKEN_LIFETIME: TimeDelta = TimeDelta::minutes(2 * 60 + 10);

/// A failure to build the token of a turn.
#[derive(Debug, thiserror::Error)]
enum IssueError {
    #[error("[mkc-api/model_gateway/issuer] invalid turn ID")]
    TurnId,
    #[error("[mkc-api/model_gateway/issuer] cannot represent a start time after the latest turn")]
    StartTime,
    #[error("[mkc-api/model_gateway/issuer] invalid turn-token expiry")]
    Expiry,
    #[error("[mkc-api/model_gateway/issuer] cannot sign the turn token")]
    Signing,
    #[error("[mkc-api/model_gateway/issuer] no Mokly key for a turn on Mokly credits")]
    NoMoklyKey,
}

/// The record, composer choice and login of a new turn.
#[expect(
    unreachable_pub,
    reason = "Unimock exposes this type in its associated types."
)]
pub struct IssueTurn {
    pub(crate) id: Uuid,
    pub(crate) session_id: Uuid,
    pub(crate) sandbox_id: Uuid,
    pub(crate) starter: UserId,
    pub(crate) model: AgentModel,
    pub(crate) effort: AgentEffort,
    pub(crate) login: TurnLogin,
    pub(crate) started_at: DateTime<Utc>,
}

/// The commands to queue after signing and before inserting the turn row.
pub(crate) type BeforeTurnInsert<'a> =
    dyn FnMut(&mut dyn Queries, &TurnCredential) -> Result<()> + 'a;

/// Issue the credential of each new turn inside the caller's transaction.
#[cfg_attr(test, unimock::unimock(api = TurnCredentialIssuerMock))]
pub(crate) trait TurnCredentialIssuer: Send + Sync {
    /// Sign the turn's token for `login`, and insert the turn's row with the
    /// token's digest. The caller queues the commands before the turn
    /// insert takes the turn and session locks.
    ///
    /// The stored start time is at least one microsecond after any earlier turn
    /// of the session. The token expires `TURN_TOKEN_LIFETIME` after that time
    /// and names no GitHub login. When `starter` has a grant with no refusal mark, the
    /// turn's row names it and the credential names the Git credential route.
    /// A turn on Mokly credits fails while the gateway holds no Mokly key.
    fn issue(
        &self,
        queries: &mut dyn Queries,
        turn: &IssueTurn,
        before_insert: &mut BeforeTurnInsert<'_>,
    ) -> Result<TurnCredential>;

    /// Whether the gateway holds a Mokly key, so that a turn can run on
    /// Mokly credits.
    fn mokly_credits(&self) -> bool;
}

/// The issuer that signs with the first key of `MKC_SECRET_KEYS`.
pub(super) struct TurnIssuer {
    key_id: String,
    key: SigningKey,
    gateway_url: String,
    git_credential_url: String,
    mokly_credits: bool,
}

impl TurnIssuer {
    /// Sign with `key`, and name `gateway_url` as the model base of each turn
    /// and `git_credential_url` as the Git route of a turn whose starter has a
    /// usable grant. `mokly_credits` says whether the gateway holds a Mokly
    /// key.
    pub(super) fn new(
        key: TurnSigningKey,
        gateway_url: String,
        git_credential_url: String,
        mokly_credits: bool,
    ) -> Self {
        let TurnSigningKey { id, key } = key;
        Self {
            key_id: id,
            key,
            gateway_url,
            git_credential_url,
            mokly_credits,
        }
    }
}

impl TurnCredentialIssuer for TurnIssuer {
    fn issue(
        &self,
        queries: &mut dyn Queries,
        turn: &IssueTurn,
        before_insert: &mut BeforeTurnInsert<'_>,
    ) -> Result<TurnCredential> {
        let (login_id, login_kind) = match turn.login {
            TurnLogin::Personal(login) | TurnLogin::Workspace(login) => {
                (login.id.to_string(), login_kind(login.kind))
            }
            TurnLogin::MoklyCredits if self.mokly_credits => {
                (MOKLY_CLAUDE_LOGIN_ID.to_owned(), LoginKind::ApiKey)
            }
            TurnLogin::MoklyCredits => return Err(Error::internal(IssueError::NoMoklyKey)),
        };
        let Ok(turn_id) = TurnId::new(turn.id.to_string()) else {
            return Err(Error::internal(IssueError::TurnId));
        };
        let started_at = match queries.latest_agent_turn_start(turn.session_id)? {
            Some(latest) => {
                let next = latest
                    .checked_add_signed(TimeDelta::microseconds(1))
                    .ok_or_else(|| Error::internal(IssueError::StartTime))?;
                turn.started_at.max(next)
            }
            None => turn.started_at,
        };
        let Some(expires_at) = started_at.checked_add_signed(TURN_TOKEN_LIFETIME) else {
            return Err(Error::internal(IssueError::Expiry));
        };
        let Ok(exp) = Timestamp::from_millis(expires_at.timestamp_millis()) else {
            return Err(Error::internal(IssueError::Expiry));
        };
        let grant = queries.usable_github_token(turn.starter)?;
        let claims = Claims {
            kid: self.key_id.clone(),
            agent: Agent::Claude,
            login_id,
            turn_id,
            exp,
            github_login_id: None,
        };
        let Ok(token) = sign(&claims, login_kind, &self.key) else {
            return Err(Error::internal(IssueError::Signing));
        };
        let credential = TurnCredential {
            gateway_url: self.gateway_url.clone(),
            token,
            login_kind,
            account: None,
            prompt_cache_ttl: None,
            git_credential_url: grant.map(|_| self.git_credential_url.clone()),
        };
        before_insert(queries, &credential)?;
        queries.insert_agent_turn(&NewAgentTurn {
            id: turn.id,
            session_id: turn.session_id,
            sandbox_id: turn.sandbox_id,
            model: turn.model,
            effort: turn.effort,
            stop_cause: None,
            login_id: claims.login_id,
            token_digest: token_digest(credential.token.expose()),
            started_at,
            expires_at,
            github_grant_id: grant,
        })?;
        Ok(credential)
    }

    fn mokly_credits(&self) -> bool {
        self.mokly_credits
    }
}

/// A subscription sends its turn token as a bearer token, and a key as a key.
fn login_kind(kind: AgentLoginKind) -> LoginKind {
    match kind {
        AgentLoginKind::Subscription => LoginKind::Token,
        AgentLoginKind::ApiKey | AgentLoginKind::Endpoint => LoginKind::ApiKey,
    }
}
