//! Authenticated encryption of stored secrets with an ordered key ring.

use std::fmt;
use std::iter;

use ring::aead::{AES_256_GCM, Aad, LessSafeKey, NONCE_LEN, Nonce, UnboundKey};
use ring::rand::SecureRandom;

/// A nonce reserved before a transaction attempt. Sealing consumes it.
pub(crate) struct SealingNonce([u8; NONCE_LEN]);

impl SealingNonce {
    pub(crate) fn generate(random: &dyn SecureRandom) -> Result<Self, Error> {
        let mut nonce = [0; NONCE_LEN];
        if random.fill(&mut nonce).is_err() {
            return Err(Error::Entropy);
        }
        Ok(Self(nonce))
    }
}

/// A sealed payload and the ID of the key needed to open it.
pub(crate) struct SealedSecret {
    pub(crate) key_id: String,
    pub(crate) bytes: Vec<u8>,
}

/// Recovered secret bytes with redacted diagnostics.
#[cfg_attr(
    not(test),
    expect(dead_code, reason = "Stored secrets are opened by a later consumer.")
)]
pub(crate) struct OpenedSecret(Vec<u8>);

#[cfg_attr(
    not(test),
    expect(dead_code, reason = "Stored secrets are opened by a later consumer.")
)]
impl OpenedSecret {
    pub(crate) fn expose(&self) -> &[u8] {
        &self.0
    }
}

impl fmt::Debug for OpenedSecret {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("OpenedSecret(<redacted>)")
    }
}

/// Failures contain no submitted data, including associated data and key IDs.
#[derive(Debug, thiserror::Error)]
pub(crate) enum Error {
    #[error("[mkc-api/secret_sealing] cannot initialize key")]
    Key,
    #[error("[mkc-api/secret_sealing] cannot generate nonce")]
    Entropy,
    #[error("[mkc-api/secret_sealing] cannot seal secret")]
    Seal,
    #[error("[mkc-api/secret_sealing] sealing key is unavailable")]
    UnknownKey,
    #[error("[mkc-api/secret_sealing] cannot open secret")]
    Open,
}

struct CipherKey {
    id: String,
    cipher: LessSafeKey,
}

impl CipherKey {
    fn new((id, material): (String, [u8; 32])) -> Result<Self, Error> {
        match UnboundKey::new(&AES_256_GCM, &material) {
            Ok(key) => Ok(Self {
                id,
                cipher: LessSafeKey::new(key),
            }),
            Err(_) => Err(Error::Key),
        }
    }
}

/// AES-256-GCM uses the first key for writes and retains earlier keys for reads.
pub(crate) struct KeyRing {
    primary: CipherKey,
    previous: Vec<CipherKey>,
}

impl KeyRing {
    pub(crate) fn new(
        keys: impl IntoIterator<Item = (String, [u8; 32])>,
    ) -> Result<Option<Self>, Error> {
        let mut keys = keys.into_iter().map(CipherKey::new);
        let Some(primary) = keys.next().transpose()? else {
            return Ok(None);
        };
        Ok(Some(Self {
            primary,
            previous: keys.collect::<Result<_, _>>()?,
        }))
    }

    pub(crate) fn seal(
        &self,
        nonce: SealingNonce,
        associated_data: &[u8],
        plaintext: &[u8],
    ) -> Result<SealedSecret, Error> {
        let mut ciphertext = plaintext.to_vec();
        let nonce_bytes = nonce.0;
        if self
            .primary
            .cipher
            .seal_in_place_append_tag(
                Nonce::assume_unique_for_key(nonce_bytes),
                Aad::from(associated_data),
                &mut ciphertext,
            )
            .is_err()
        {
            return Err(Error::Seal);
        }
        let mut bytes = nonce_bytes.to_vec();
        bytes.append(&mut ciphertext);
        Ok(SealedSecret {
            key_id: self.primary.id.clone(),
            bytes,
        })
    }

    #[cfg_attr(
        not(test),
        expect(dead_code, reason = "The gateway will open stored logins.")
    )]
    pub(crate) fn open(
        &self,
        key_id: &str,
        associated_data: &[u8],
        bytes: &[u8],
    ) -> Result<OpenedSecret, Error> {
        let key = iter::once(&self.primary)
            .chain(&self.previous)
            .find(|key| key.id == key_id)
            .ok_or(Error::UnknownKey)?;
        let (nonce, ciphertext) = bytes.split_at_checked(NONCE_LEN).ok_or(Error::Open)?;
        let Ok(nonce) = Nonce::try_assume_unique_for_key(nonce) else {
            return Err(Error::Open);
        };
        let mut buffer = ciphertext.to_vec();
        let Ok(plaintext) =
            key.cipher
                .open_in_place(nonce, Aad::from(associated_data), &mut buffer)
        else {
            return Err(Error::Open);
        };
        let length = plaintext.len();
        buffer.truncate(length);
        Ok(OpenedSecret(buffer))
    }
}

#[cfg(test)]
#[path = "_tests_/secret_sealing_tests.rs"]
mod tests;
