//! Signed session screen capabilities.

use hmac::{Hmac, KeyInit, Mac};
use mkc_domain::ids::UserId;
use sha2::Sha256;
use uuid::Uuid;

use crate::access_error::{AccessErrorResultExt, Result};

const PREFIX: &str = "screens-v1";

/// Lifetime of a granted screen capability and its cookie.
pub const SCREEN_CAPABILITY_SECONDS: i64 = 300;

/// The branch and reader that a capability admits.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ScreenCapability {
    /// The exact branch that the cookie admits.
    pub branch: Uuid,
    /// Reader whose membership must still allow access.
    pub user: UserId,
    /// Exclusive expiry in UTC Unix seconds.
    pub expires: i64,
}

/// A signer that uses the configured catalogue key and a screen-specific payload prefix.
pub struct ScreenCapabilities {
    mac: Hmac<Sha256>,
}

impl ScreenCapabilities {
    /// Load a 256-bit hexadecimal signing key.
    pub fn new(key: &str) -> Result<Self> {
        let mut bytes = [0; 32];
        hex::decode_to_slice(key, &mut bytes).context("decode screen signing key")?;
        let mac = Hmac::new_from_slice(&bytes).context("initialize screen signer")?;
        Ok(Self { mac })
    }

    /// Return a cookie value for the branch, reader and expiry.
    pub fn sign(&self, claim: ScreenCapability) -> String {
        let payload = format!("{PREFIX}.{}.{}.{}", claim.branch, claim.user, claim.expires);
        let mut mac = self.mac.clone();
        mac.update(payload.as_bytes());
        format!("{payload}.{}", hex::encode(mac.finalize().into_bytes()))
    }

    /// Verify the MAC in constant time and recover a screen-specific claim.
    pub fn verify(&self, value: &str) -> Option<ScreenCapability> {
        if value.len() > 256 {
            return None;
        }
        let (payload, signature) = value.rsplit_once('.')?;
        let mut signature_bytes = [0; 32];
        hex::decode_to_slice(signature, &mut signature_bytes).ok()?;
        let mut mac = self.mac.clone();
        mac.update(payload.as_bytes());
        mac.verify_slice(&signature_bytes).ok()?;

        let mut parts = payload.split('.');
        if parts.next()? != PREFIX {
            return None;
        }
        let branch = parts.next()?.parse().ok()?;
        let user = UserId(parts.next()?.parse().ok()?);
        let expires = parts.next()?.parse().ok()?;
        if parts.next().is_some() {
            return None;
        }
        Some(ScreenCapability {
            branch,
            user,
            expires,
        })
    }
}

#[cfg(test)]
#[path = "_tests_/capability_tests.rs"]
mod tests;
