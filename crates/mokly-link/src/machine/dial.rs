//! Authenticate an HTTP/1.1 WebSocket upgrade on a TCP or TLS stream.

use std::sync::Arc;
use std::time::Duration;

use base64::{Engine, engine::general_purpose::STANDARD};
use bytes::Bytes;
use http::header::{
    AUTHORIZATION, CONNECTION, HOST, RETRY_AFTER, SEC_WEBSOCKET_ACCEPT, SEC_WEBSOCKET_KEY,
    SEC_WEBSOCKET_VERSION, UPGRADE,
};
use http::{HeaderMap, HeaderValue, Request, StatusCode};
use http_body_util::Empty;
use hyper::client::conn::http1;
use hyper_util::rt::TokioIo;
use ring::digest::{Context, SHA1_FOR_LEGACY_USE_ONLY};
use ring::rand::{SecureRandom, SystemRandom};
use rustls::ClientConfig;
use rustls::crypto::aws_lc_rs;
use rustls::pki_types::{CertificateDer, ServerName};
use rustls_platform_verifier::Verifier;
use thiserror::Error;
use tokio::io::{AsyncRead, AsyncWrite};
use tokio::net::TcpStream;
use tokio_rustls::TlsConnector;
use tokio_util::task::AbortOnDropHandle;
use url::{Host, Position, Url};

use crate::socket::{Socket, client};
use crate::wire::exchange::LinkToken;

const WEBSOCKET_GUID: &[u8] = b"258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const UNAVAILABLE: DialError = DialError::Unavailable {
    status: None,
    retry_after: None,
};
const BAD_UPGRADE: DialError = DialError::Unavailable {
    status: Some(101),
    retry_after: None,
};

/// Why the machine could not open the socket.
#[derive(Debug, Error, Eq, PartialEq)]
pub enum DialError {
    /// The upgrade answered 401.
    #[error("[mokly-link/dial] the host rejected the link token")]
    TokenRejected,
    /// The host did not establish a working socket.
    #[error("[mokly-link/dial] the socket is unavailable")]
    Unavailable {
        /// The HTTP status if the host answered.
        status: Option<u16>,
        /// A positive `Retry-After` delay, if the host supplied one.
        retry_after: Option<Duration>,
    },
}

pub(super) async fn dial(
    url: &Url,
    token: &LinkToken,
    extra_roots: &[CertificateDer<'static>],
) -> Result<Box<dyn Socket>, DialError> {
    let (Some(host), Some(port)) = (url.host(), url.port_or_known_default()) else {
        return Err(UNAVAILABLE);
    };
    let name = match host {
        Host::Domain(name) => name.to_owned(),
        Host::Ipv4(ip) => ip.to_string(),
        Host::Ipv6(ip) => ip.to_string(),
    };
    if !matches!(url.scheme(), "ws" | "wss") {
        return Err(UNAVAILABLE);
    }
    let Ok(stream) = TcpStream::connect((name.as_str(), port)).await else {
        return Err(UNAVAILABLE);
    };
    if url.scheme() == "wss" {
        let Ok(server_name) = ServerName::try_from(name) else {
            return Err(UNAVAILABLE);
        };
        let Ok(stream) = tls_connector(extra_roots)?
            .connect(server_name, stream)
            .await
        else {
            return Err(UNAVAILABLE);
        };
        upgrade(stream, url, token).await
    } else {
        upgrade(stream, url, token).await
    }
}

fn tls_connector(extra_roots: &[CertificateDer<'static>]) -> Result<TlsConnector, DialError> {
    let provider = Arc::new(aws_lc_rs::default_provider());
    let Ok(verifier) = Verifier::new_with_extra_roots(
        webpki_root_certs::TLS_SERVER_ROOT_CERTS
            .iter()
            .chain(extra_roots)
            .cloned(),
        provider.clone(),
    ) else {
        return Err(UNAVAILABLE);
    };
    let Ok(config) =
        ClientConfig::builder_with_provider(provider).with_safe_default_protocol_versions()
    else {
        return Err(UNAVAILABLE);
    };
    Ok(TlsConnector::from(Arc::new(
        config
            .dangerous()
            .with_custom_certificate_verifier(Arc::new(verifier))
            .with_no_client_auth(),
    )))
}

async fn upgrade(
    stream: impl AsyncRead + AsyncWrite + Send + Unpin + 'static,
    url: &Url,
    token: &LinkToken,
) -> Result<Box<dyn Socket>, DialError> {
    let mut nonce = [0; 16];
    if SystemRandom::new().fill(&mut nonce).is_err() {
        return Err(UNAVAILABLE);
    }
    let key = STANDARD.encode(nonce);
    let request = upgrade_request(url, token, &key)?;
    let Ok((mut send, connection)) = http1::handshake(TokioIo::new(stream)).await else {
        return Err(UNAVAILABLE);
    };
    let connection = AbortOnDropHandle::new(tokio::spawn(connection.with_upgrades()));
    let Ok(mut response) = send.send_request(request).await else {
        return Err(UNAVAILABLE);
    };
    match response.status() {
        StatusCode::UNAUTHORIZED => return Err(DialError::TokenRejected),
        StatusCode::SWITCHING_PROTOCOLS => {}
        status => {
            return Err(DialError::Unavailable {
                status: Some(status.as_u16()),
                retry_after: retry_after(response.headers()),
            });
        }
    }
    if !valid_upgrade(response.headers(), &key) {
        return Err(BAD_UPGRADE);
    }
    let Ok(upgraded) = hyper::upgrade::on(&mut response).await else {
        return Err(BAD_UPGRADE);
    };
    let _ = connection.await;
    Ok(client(TokioIo::new(upgraded)))
}

fn upgrade_request(
    url: &Url,
    token: &LinkToken,
    key: &str,
) -> Result<Request<Empty<Bytes>>, DialError> {
    let Ok(mut auth) = HeaderValue::from_str(&format!("Bearer {}", token.expose())) else {
        return Err(UNAVAILABLE);
    };
    auth.set_sensitive(true);
    let target = &url[Position::BeforePath..Position::AfterQuery];
    let host = &url[Position::BeforeHost..Position::AfterPort];
    let request = Request::get(target)
        .header(HOST, host)
        .header(UPGRADE, "websocket")
        .header(CONNECTION, "Upgrade")
        .header(SEC_WEBSOCKET_KEY, key)
        .header(SEC_WEBSOCKET_VERSION, "13")
        .header(AUTHORIZATION, auth)
        .body(Empty::new());
    match request {
        Ok(request) => Ok(request),
        Err(_) => Err(UNAVAILABLE),
    }
}

fn valid_upgrade(headers: &HeaderMap, key: &str) -> bool {
    let mut digest = Context::new(&SHA1_FOR_LEGACY_USE_ONLY);
    digest.update(key.as_bytes());
    digest.update(WEBSOCKET_GUID);
    let expected = STANDARD.encode(digest.finish().as_ref());
    let mut accepts = headers.get_all(SEC_WEBSOCKET_ACCEPT).iter();
    accepts
        .next()
        .is_some_and(|value| value == expected.as_str())
        && accepts.next().is_none()
        && headers
            .get(UPGRADE)
            .is_some_and(|value| value.as_bytes().eq_ignore_ascii_case(b"websocket"))
        && headers.get_all(CONNECTION).iter().any(|value| {
            value
                .as_bytes()
                .split(|byte| *byte == b',')
                .any(|token| token.trim_ascii().eq_ignore_ascii_case(b"upgrade"))
        })
}

fn retry_after(headers: &HeaderMap) -> Option<Duration> {
    let value = headers.get(RETRY_AFTER)?.to_str().ok()?;
    if !value.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    let seconds = value.parse().ok()?;
    (seconds > 0).then(|| Duration::from_secs(seconds))
}
