//! The HTTP clients of login, publish, and connect, with one route rule for loopback URLs.

use std::net::{Ipv4Addr, Ipv6Addr, SocketAddr};
use std::time::Duration;

use mokly_model::loopback::is_loopback;
use reqwest::{Certificate, Client, redirect, retry};
use thiserror::Error;
use url::Url;

/// The loopback URLs whose requests never use an environment proxy.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum DirectLoopback {
    /// Each `http:` URL. An `https:` URL follows the environment proxies, which only
    /// tunnel its TLS connection. The clients then send plain HTTP to loopback only.
    Http,
    /// Each `http:` and each `https:` URL.
    HttpAndHttps,
}

/// The two clients of one command. They follow no redirect and make no retry, and they
/// trust the operating system roots and the bundled Mozilla roots.
pub struct HttpClients {
    direct_loopback: DirectLoopback,
    direct: Client,
    environment: Client,
}

/// A client could not be initialized.
#[derive(Debug, Error)]
#[error("[mokly-login/transport] could not initialize the HTTP client")]
pub struct ClientError;

impl HttpClients {
    /// Build the clients. `timeout` covers a request and the full read of its answer.
    pub fn new(direct_loopback: DirectLoopback, timeout: Duration) -> Result<Self, ClientError> {
        let roots = webpki_root_certs::TLS_SERVER_ROOT_CERTS
            .iter()
            .map(|certificate| Certificate::from_der(certificate.as_ref()))
            .collect::<Result<Vec<_>, _>>();
        let Ok(roots) = roots else {
            return Err(ClientError);
        };
        let builder = || {
            Client::builder()
                .tls_certs_merge(roots.clone())
                .redirect(redirect::Policy::none())
                .retry(retry::never())
                .referer(false)
                .timeout(timeout)
        };
        let direct = builder()
            .no_proxy()
            .resolve_to_addrs(
                "localhost",
                &[
                    SocketAddr::from((Ipv6Addr::LOCALHOST, 0)),
                    SocketAddr::from((Ipv4Addr::LOCALHOST, 0)),
                ],
            )
            .build();
        let environment = builder()
            .https_only(direct_loopback == DirectLoopback::Http)
            .build();
        match (direct, environment) {
            (Ok(direct), Ok(environment)) => Ok(Self {
                direct_loopback,
                direct,
                environment,
            }),
            _ => Err(ClientError),
        }
    }

    /// The client for a request to `url`: the direct one for a loopback URL, which uses no
    /// proxy and resolves `localhost` to the loopback addresses, or else the one that
    /// follows the environment proxies and `NO_PROXY`.
    pub fn client(&self, url: &Url) -> &Client {
        let scheme = url.scheme() == "http" || self.direct_loopback == DirectLoopback::HttpAndHttps;
        if scheme && url.host().is_some_and(is_loopback) {
            &self.direct
        } else {
            &self.environment
        }
    }
}
