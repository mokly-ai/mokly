//! Convert the runtime's hex seed to base64url connect credentials.

use std::str;

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;

use super::error::{Error, ErrorResultExt, Result};

#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/connect/credentials] runtime secret must contain 64 hexadecimal characters")]
struct InvalidSecret;

pub(super) fn code(secret: &str) -> Result<String> {
    Ok(URL_SAFE_NO_PAD.encode(&decode(secret)?[..16]))
}

pub(super) fn token(secret: &str) -> Result<String> {
    Ok(URL_SAFE_NO_PAD.encode(decode(secret)?))
}

fn decode(secret: &str) -> Result<[u8; 32]> {
    let mut bytes = [0; 32];
    if secret.len() != 64 || !secret.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err(Error::internal(InvalidSecret));
    }
    let (pairs, _) = secret.as_bytes().as_chunks::<2>();
    for (byte, pair) in bytes.iter_mut().zip(pairs) {
        let digits = str::from_utf8(pair).context("decode credential hex text")?;
        *byte = u8::from_str_radix(digits, 16).context("decode credential hex byte")?;
    }
    Ok(bytes)
}
