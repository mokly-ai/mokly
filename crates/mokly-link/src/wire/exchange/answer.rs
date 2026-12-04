//! Validate the exchange answer before the machine uses any of its URLs.

use std::fmt;

use serde::Serialize;
use thiserror::Error;
use url::{Host, Url};

use super::LinkToken;
use crate::wire::fields::Fields;

/// The four fields a machine uses from a successful exchange answer.
#[derive(Clone, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExchangeAnswer {
    /// The bearer token for the upgrade request.
    pub link_token: LinkToken,
    /// The socket URL on the exchange origin.
    pub link_url: Url,
    /// The origin that the local serve process admits.
    pub host_origin: String,
    /// The URL for viewing the checkout.
    pub viewer_url: Url,
}

/// Why a machine cannot accept an exchange answer.
#[derive(Debug, Error, Eq, PartialEq)]
pub enum AnswerError {
    /// The body is not a JSON object.
    #[error("[mokly-link/exchange] expected a JSON answer object")]
    InvalidJson,
    /// The link token is missing or fails its grammar.
    #[error("[mokly-link/exchange] invalid linkToken")]
    LinkToken,
    /// The link URL is missing or is not absolute.
    #[error("[mokly-link/exchange] invalid linkUrl")]
    LinkUrl,
    /// The link URL does not use the WebSocket scheme for the endpoint.
    #[error("[mokly-link/exchange] incorrect linkUrl scheme")]
    LinkScheme,
    /// The link URL has a different host than the endpoint.
    #[error("[mokly-link/exchange] incorrect linkUrl host")]
    LinkHost,
    /// The link URL has a different effective port than the endpoint.
    #[error("[mokly-link/exchange] incorrect linkUrl port")]
    LinkPort,
    /// The link URL includes user information.
    #[error("[mokly-link/exchange] linkUrl contains user information")]
    LinkCredentials,
    /// The host origin includes components other than its scheme, host, and port.
    #[error("[mokly-link/exchange] invalid hostOrigin")]
    HostOrigin,
    /// The viewer URL is missing or is not absolute.
    #[error("[mokly-link/exchange] invalid viewerUrl")]
    ViewerUrl,
    /// The viewer URL uses a scheme other than HTTPS or HTTP.
    #[error("[mokly-link/exchange] incorrect viewerUrl scheme")]
    ViewerScheme,
    /// The unencrypted viewer URL does not use a loopback host.
    #[error("[mokly-link/exchange] HTTP viewerUrl requires a loopback host")]
    ViewerHost,
}

impl fmt::Debug for ExchangeAnswer {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("ExchangeAnswer")
            .field("link_token", &self.link_token)
            .finish_non_exhaustive()
    }
}

impl ExchangeAnswer {
    /// Read the required fields and ignore unrecognized fields.
    pub fn parse(body: &[u8], endpoint: &Url) -> Result<Self, AnswerError> {
        let Ok(fields) = serde_json::from_slice::<Fields<'_>>(body) else {
            return Err(AnswerError::InvalidJson);
        };
        let Ok(token) = fields.decode::<String>("linkToken") else {
            return Err(AnswerError::LinkToken);
        };
        let link_token = LinkToken::new(token)?;

        let Ok(link) = fields.decode::<String>("linkUrl") else {
            return Err(AnswerError::LinkUrl);
        };
        let link_url = link_url(&link, endpoint)?;

        let Ok(host_origin) = fields.decode::<String>("hostOrigin") else {
            return Err(AnswerError::HostOrigin);
        };
        if !valid_origin(&host_origin) {
            return Err(AnswerError::HostOrigin);
        }

        let Ok(viewer) = fields.decode::<String>("viewerUrl") else {
            return Err(AnswerError::ViewerUrl);
        };
        let viewer_url = viewer_url(&viewer)?;
        Ok(Self {
            link_token,
            link_url,
            host_origin,
            viewer_url,
        })
    }
}

fn link_url(value: &str, endpoint: &Url) -> Result<Url, AnswerError> {
    let Ok(url) = Url::parse(value) else {
        return Err(AnswerError::LinkUrl);
    };
    if !matches!(
        (endpoint.scheme(), url.scheme()),
        ("https", "wss") | ("http", "ws")
    ) {
        return Err(AnswerError::LinkScheme);
    }
    if url.host().is_none() || url.host() != endpoint.host() {
        return Err(AnswerError::LinkHost);
    }
    if url.port_or_known_default() != endpoint.port_or_known_default() {
        return Err(AnswerError::LinkPort);
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err(AnswerError::LinkCredentials);
    }
    Ok(url)
}

fn valid_origin(value: &str) -> bool {
    let Some((_, authority)) = value.split_once("://") else {
        return false;
    };
    !authority.ends_with(':')
        && !authority.contains(['/', '\\', '?', '#', '@'])
        && !value
            .chars()
            .any(|character| character.is_whitespace() || character.is_control())
        && Url::parse(value).is_ok_and(|url| url.has_host())
}

fn viewer_url(value: &str) -> Result<Url, AnswerError> {
    let Ok(url) = Url::parse(value) else {
        return Err(AnswerError::ViewerUrl);
    };
    let Some(host) = url.host() else {
        return Err(AnswerError::ViewerUrl);
    };
    match url.scheme() {
        "https" => return Ok(url),
        "http" => {}
        _ => return Err(AnswerError::ViewerScheme),
    }
    let loopback = match host {
        Host::Domain(name) => name == "localhost",
        Host::Ipv4(ip) => ip.is_loopback(),
        Host::Ipv6(ip) => ip.is_loopback(),
    };
    if !loopback {
        return Err(AnswerError::ViewerHost);
    }
    Ok(url)
}
