//! Sign one turn token for each turn and record the turn's row.

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use chrono::{DateTime, TimeDelta, Utc};
use ed25519_dalek::SigningKey;
use mkc_domain::ids::UserId;
use mkc_store_interface::agent_logins::{AgentLoginKind, TurnLogin};
use mkc_store_interface::agent_turns::NewAgentTurn;
use mkc_store_interface::error::{Error, Result};
use mkc_store_interface::store::Queries;
use runner_protocol::credentials::{LoginKind, TurnCredential};
use runner_protocol::ids::TurnId;
use runner_protocol::turns::Agent;
use runner_protocol::wire::Timestamp;
use runner_sidecar::token::{Claims, sign};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use super::keys::TurnSigningKey;
use super::mokly_keys::MOKLY_CLAUDE_LOGIN_ID;

/// The lifetime of a turn token: the 2-hour cap of a turn and 10 minutes.
const TURN_TOKEN_LIFETIME: TimeDelta = TimeDelta::minutes(2 * 60 + 10);

/// A failure to build the token of a turn.
#[derive(Debug, thiserror::Error)]
enum IssueError {
    #[error("[mkc-api/model_gateway/issuer] invalid turn ID")]
    TurnId,
    #[error("[mkc-api/model_gateway/issuer] invalid turn-token expiry")]
    Expiry,
    #[error("[mkc-api/model_gateway/issuer] cannot sign the turn token")]
    Signing,
    #[error("[mkc-api/model_gateway/issuer] no Mokly key for a turn on Mokly credits")]
    NoMoklyKey,
}

/// Issue the credential of each new turn inside the caller's transaction.
#[cfg_attr(test, unimock::unimock(api = TurnCredentialIssuerMock))]
pub(crate) trait TurnCredentialIssuer: Send + Sync {
    /// Sign the turn's token for `login`, and insert the turn's row with the
    /// token's digest.
    ///
    /// The token expires `TURN_TOKEN_LIFETIME` after `started_at`. When
    /// `starter` has a grant with no refusal mark, the token names it as the
    /// turn's GitHub login and the credential names the Git credential route.
    /// A turn on Mokly credits fails while the gateway holds no Mokly key.
    fn issue(
        &self,
        queries: &mut dyn Queries,
        session_id: Uuid,
        turn_id: Uuid,
        starter: UserId,
        login: TurnLogin,
        started_at: DateTime<Utc>,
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
    /// and `git_credential_url` as the Git route of a turn with a GitHub login.
    /// `mokly_credits` says whether the gateway holds a Mokly key.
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
        session_id: Uuid,
        turn_id: Uuid,
        starter: UserId,
        login: TurnLogin,
        started_at: DateTime<Utc>,
    ) -> Result<TurnCredential> {
        let (login_id, login_kind) = match login {
            TurnLogin::Personal(login) | TurnLogin::Workspace(login) => {
                (login.id.to_string(), login_kind(login.kind))
            }
            TurnLogin::MoklyCredits if self.mokly_credits => {
                (MOKLY_CLAUDE_LOGIN_ID.to_owned(), LoginKind::ApiKey)
            }
            TurnLogin::MoklyCredits => return Err(Error::internal(IssueError::NoMoklyKey)),
        };
        let Ok(turn) = TurnId::new(turn_id.to_string()) else {
            return Err(Error::internal(IssueError::TurnId));
        };
        let Some(expires_at) = started_at.checked_add_signed(TURN_TOKEN_LIFETIME) else {
            return Err(Error::internal(IssueError::Expiry));
        };
        let Ok(exp) = Timestamp::from_millis(expires_at.timestamp_millis()) else {
            return Err(Error::internal(IssueError::Expiry));
        };
        let github_login = queries.usable_github_token(starter)?;
        let claims = Claims {
            kid: self.key_id.clone(),
            agent: Agent::Claude,
            login_id,
            turn_id: turn,
            exp,
            github_login_id: github_login.map(|grant| grant.to_string()),
        };
        let Ok(token) = sign(&claims, login_kind, &self.key) else {
            return Err(Error::internal(IssueError::Signing));
        };
        queries.insert_agent_turn(&NewAgentTurn {
            id: turn_id,
            session_id,
            login_id: claims.login_id,
            token_digest: URL_SAFE_NO_PAD.encode(Sha256::digest(token.expose().as_bytes())),
            started_at,
            expires_at,
        })?;
        Ok(TurnCredential {
            gateway_url: self.gateway_url.clone(),
            token,
            login_kind,
            account: None,
            prompt_cache_ttl: None,
            git_credential_url: github_login.map(|_| self.git_credential_url.clone()),
        })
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
