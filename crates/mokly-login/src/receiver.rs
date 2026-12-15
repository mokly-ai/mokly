//! Receiver origin and discovery URL validation.

use std::fmt::{self, Display};

use url::{Host, Url};

use crate::{Error, Result};

/// Receiver used when neither the option nor the environment specifies an endpoint.
pub const DEFAULT_RECEIVER: &str = "https://api.mokly.ai";
const DISCOVERY_PATH: &str = "/.well-known/oauth-authorization-server";

/// An HTTP receiver origin without a path or a query.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Receiver(OAuthUrl);

impl Receiver {
    /// Select the option, environment value, or the default receiver in that order.
    pub fn resolve(endpoint: Option<&str>, environment: Option<&str>) -> Result<Self> {
        let mut url = OAuthUrl::parse(endpoint.or(environment).unwrap_or(DEFAULT_RECEIVER))
            .ok_or(Error::Endpoint)?;
        url.0.set_path("/");
        url.0.set_query(None);
        Ok(Self(url))
    }

    /// The canonical origin and persistent store key.
    pub fn origin(&self) -> &str {
        self.0.as_url().as_str().trim_end_matches('/')
    }

    /// Whether the receiver names a loopback IP address or localhost.
    pub fn is_loopback(&self) -> bool {
        self.0.as_url().host().is_some_and(is_loopback)
    }

    pub(crate) fn discovery(&self) -> OAuthUrl {
        let mut url = self.0.clone();
        url.0.set_path(DISCOVERY_PATH);
        url
    }
}

impl Display for Receiver {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.origin())
    }
}

/// An endpoint that meets the OAuth transport policy.
#[derive(Clone, Debug, Eq, PartialEq)]
pub(crate) struct OAuthUrl(Url);

impl OAuthUrl {
    pub(crate) fn parse(value: &str) -> Option<Self> {
        let url = Url::parse(value).ok()?;
        let host = url.host()?;
        if !url.username().is_empty() || url.password().is_some() || url.fragment().is_some() {
            return None;
        }
        match url.scheme() {
            "https" => Some(Self(url)),
            "http" if is_loopback(host) => Some(Self(url)),
            _ => None,
        }
    }

    pub(crate) fn as_url(&self) -> &Url {
        &self.0
    }
}

fn is_loopback(host: Host<&str>) -> bool {
    match host {
        Host::Domain(name) => name == "localhost",
        Host::Ipv4(ip) => ip.is_loopback(),
        Host::Ipv6(ip) => ip.is_loopback(),
    }
}
