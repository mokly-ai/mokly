//! Version dispatch of the connect exchange body through the parser of `mokly-link`.

use mokly_link::wire::exchange::{ExchangeRequest, RequestError};

use super::error::{Error, Result};

/// An exchange body that passed the checks that come before admission.
pub(super) enum Body {
    /// A version 1 request whose fields match the link grammar.
    Current(Box<ExchangeRequest>),
    /// A body of a link version that the service does not accept, whatever its other fields.
    OtherVersion,
}

impl Body {
    /// Read `linkVersion` first, and check the other fields only for version 1.
    pub(super) fn read(body: &[u8]) -> Result<Self> {
        match ExchangeRequest::parse(body) {
            Ok(request) => Ok(Self::Current(Box::new(request))),
            Err(RequestError::UnsupportedVersion) => Ok(Self::OtherVersion),
            Err(
                RequestError::InvalidJson
                | RequestError::MissingField { .. }
                | RequestError::UnknownField { .. }
                | RequestError::DuplicateField { .. }
                | RequestError::InvalidField { .. },
            ) => Err(Error::InvalidInput),
        }
    }
}
