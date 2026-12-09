//! Match pong payloads to outstanding host pings.

use bytes::Bytes;
use parking_lot::Mutex;
use ring::error::Unspecified;
use ring::hmac::{self, HMAC_SHA256, Key};
use ring::rand::{SecureRandom, SystemRandom};

/// The counters describe the pending range. The tag proves that the peer
/// saw the ping without keeping an entry for each pending payload.
pub(super) struct HostPings {
    key: Key,
    outstanding: Mutex<Outstanding>,
}

#[derive(Default)]
struct Outstanding {
    oldest: u64,
    next: u64,
}

impl HostPings {
    pub(super) fn new() -> Result<Self, Unspecified> {
        let mut secret = [0; 32];
        SystemRandom::new().fill(&mut secret)?;
        Ok(Self {
            key: Key::new(HMAC_SHA256, &secret),
            outstanding: Mutex::default(),
        })
    }

    pub(super) fn ping(&self) -> Option<Bytes> {
        let sequence = {
            let mut outstanding = self.outstanding.lock();
            let sequence = outstanding.next;
            outstanding.next = sequence.checked_add(1)?;
            sequence.to_be_bytes()
        };
        let tag = hmac::sign(&self.key, &sequence);
        let mut payload = Vec::with_capacity(sequence.len() + tag.as_ref().len());
        payload.extend_from_slice(&sequence);
        payload.extend_from_slice(tag.as_ref());
        Some(Bytes::from(payload))
    }

    pub(super) fn acknowledge(&self, payload: &[u8]) -> bool {
        let Some((sequence, tag)) = payload.split_first_chunk::<8>() else {
            return false;
        };
        if hmac::verify(&self.key, sequence, tag).is_err() {
            return false;
        }
        let sequence = u64::from_be_bytes(*sequence);
        let mut outstanding = self.outstanding.lock();
        if !(outstanding.oldest..outstanding.next).contains(&sequence) {
            return false;
        }
        outstanding.oldest = sequence + 1;
        true
    }
}
