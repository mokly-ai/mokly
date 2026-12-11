//! Receiver origin and discovery URL validation.

use std::fmt::{self, Display};

use url::Url;

use crate::{Error, Result};

const DEFAULT_RECEIVER: &str = "https://api.mokly.ai";
const DISCOVERY_PATH: &str = "/.well-known/oauth-authorization-server";

/// An HTTP receiver origin without a path or a query.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Receiver(Url);

impl Receiver {
    /// Select the option, environment value, or the default receiver in that order.
    pub fn resolve(endpoint: Option<&str>, environment: Option<&str>) -> Result<Self> {
        let mut url = endpoint_url(endpoint.or(environment).unwrap_or(DEFAULT_RECEIVER))
            .ok_or(Error::Endpoint)?;
        url.set_path("/");
        url.set_query(None);
        Ok(Self(url))
    }

    /// The canonical origin and persistent store key.
    pub fn origin(&self) -> &str {
        self.0.as_str().trim_end_matches('/')
    }

    pub(crate) fn discovery(&self) -> Url {
        let mut url = self.0.clone();
        url.set_path(DISCOVERY_PATH);
        url
    }
}

impl Display for Receiver {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.origin())
    }
}

pub(crate) fn endpoint_url(value: &str) -> Option<Url> {
    let url = Url::parse(value).ok()?;
    (matches!(url.scheme(), "http" | "https")
        && url.host_str().is_some()
        && url.username().is_empty()
        && url.password().is_none()
        && url.fragment().is_none())
    .then_some(url)
}
