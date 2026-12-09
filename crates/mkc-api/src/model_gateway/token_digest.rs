//! The digest that a turn row keeps of each token: the unpadded base64url
//! SHA-256 of the token's text.
//!
//! The issuer keeps the digest of each turn token, and the Git credential
//! route finds a turn by the digest of its bearer token. Each scoped token's
//! row keeps the digest of the user token that made it.

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use sha2::{Digest, Sha256};

/// The unpadded base64url SHA-256 digest of `token`.
pub(super) fn token_digest(token: &str) -> String {
    URL_SAFE_NO_PAD.encode(Sha256::digest(token.as_bytes()))
}
