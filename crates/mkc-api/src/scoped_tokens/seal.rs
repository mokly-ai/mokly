//! The seal of a turn's scoped GitHub token and the row that it binds.
//!
//! A scoped token is sealed as its own text with the key ring of
//! `MKC_SECRET_KEYS`. The associated data names the token's row and its turn,
//! so a copied row never opens as the token of another row or turn.

use mkc_github_interface::credentials::Secret;
use ring::rand::SystemRandom;
use uuid::Uuid;

use crate::secret_sealing::{Error, KeyRing, SealedSecret, SealingNonce};

/// The row that the seal of a scoped token binds.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct TokenBinding {
    /// The token's row.
    pub(crate) id: Uuid,
    /// The turn of the token.
    pub(crate) turn: Uuid,
}

impl TokenBinding {
    /// The associated data of the seal. It names every field, so a field
    /// left out of the text is an unused binding.
    fn associated_data(self) -> String {
        let Self { id, turn } = self;
        format!("mokly/github-scoped-token/v1/{id}/{turn}")
    }
}

/// Seal `token` for the row of `binding` under a new nonce.
#[cfg_attr(
    not(test),
    expect(dead_code, reason = "No production path makes a scoped token yet.")
)]
pub(crate) fn seal(
    keys: &KeyRing,
    binding: TokenBinding,
    token: &Secret,
) -> Result<SealedSecret, Error> {
    let nonce = SealingNonce::generate(&SystemRandom::new())?;
    keys.seal(
        nonce,
        binding.associated_data().as_bytes(),
        token.expose().as_bytes(),
    )
}

/// Open the token that `key_id` sealed as `sealed` for the row of `binding`.
///
/// A failed open or bytes that are not text give `None`. Neither error is
/// kept, because either can quote the token.
pub(crate) fn open(
    keys: &KeyRing,
    binding: TokenBinding,
    key_id: &str,
    sealed: &[u8],
) -> Option<Secret> {
    let opened = keys
        .open(key_id, binding.associated_data().as_bytes(), sealed)
        .ok()?;
    let token = String::from_utf8(opened.expose().to_vec()).ok()?;
    Some(Secret::new(token))
}
