//! The sealed tokens of a member's GitHub grant and the row that they bind.
//!
//! A grant seals one JSON document with the key ring of `MKC_SECRET_KEYS`:
//! the user access token, its refresh token, and the access token's expiry in
//! Unix milliseconds. The associated data names the grant, the member and the
//! GitHub account, so a copied row never opens as another member's grant.

use mkc_domain::ids::UserId;
use mkc_store_interface::github_token::StoredGitHubToken;
use ring::rand::SystemRandom;
use runner_protocol::sensitive::SensitiveString;
use runner_protocol::wire::Timestamp;
use runner_sidecar::logins::Tokens;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::secret_sealing::{Error, KeyRing, SealedSecret, SealingNonce};

/// The row that the seal of a grant binds.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct GrantBinding {
    /// The grant.
    pub(crate) id: Uuid,
    /// The member who granted the tokens.
    pub(crate) user: UserId,
    /// The member's linked GitHub account.
    pub(crate) github_user: i64,
}

impl GrantBinding {
    /// The binding of a stored grant's row.
    pub(crate) fn of(stored: &StoredGitHubToken) -> Self {
        Self {
            id: stored.id,
            user: stored.user_id,
            github_user: stored.github_user_id,
        }
    }

    /// The associated data of the seal. It names every field, so a field
    /// left out of the text is an unused binding.
    fn associated_data(self) -> String {
        let Self {
            id,
            user,
            github_user,
        } = self;
        format!("mokly/github-user-token/v1/{id}/{}/{github_user}", user.0)
    }
}

/// The sealed fields of a grant.
#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct GrantDocument {
    access_token: String,
    refresh_token: String,
    expires_at: i64,
}

/// Seal `tokens` for the row of `binding` under a new nonce.
pub(crate) fn seal(
    keys: &KeyRing,
    binding: GrantBinding,
    tokens: &Tokens,
) -> Result<SealedSecret, Error> {
    let document = GrantDocument {
        access_token: tokens.access_token.expose().to_owned(),
        refresh_token: tokens.refresh_token.expose().to_owned(),
        expires_at: tokens.expires_at.as_millis(),
    };
    let Ok(plaintext) = serde_json::to_vec(&document) else {
        return Err(Error::Seal);
    };
    let nonce = SealingNonce::generate(&SystemRandom::new())?;
    keys.seal(nonce, binding.associated_data().as_bytes(), &plaintext)
}

/// Open the sealed tokens of a stored grant.
///
/// A failed open or a document that does not parse gives `None`. Neither
/// error is kept, because either can quote the tokens.
pub(crate) fn open(keys: &KeyRing, stored: &StoredGitHubToken) -> Option<Tokens> {
    let data = GrantBinding::of(stored).associated_data();
    let opened = keys
        .open(&stored.secret_key_id, data.as_bytes(), &stored.secret)
        .ok()?;
    let document: GrantDocument = serde_json::from_slice(opened.expose()).ok()?;
    Some(Tokens {
        access_token: SensitiveString::new(document.access_token),
        refresh_token: SensitiveString::new(document.refresh_token),
        expires_at: Timestamp::from_millis(document.expires_at).ok()?,
    })
}
