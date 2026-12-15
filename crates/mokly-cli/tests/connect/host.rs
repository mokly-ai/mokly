//! Script the exchange and upgrades, with real Mokly host channels after 101.

use std::collections::VecDeque;
use std::sync::{Arc, Mutex};

use base64::{Engine, engine::general_purpose::STANDARD};
use bytes::Bytes;
use futures_util::{StreamExt, stream};
use http::header::{
    AUTHORIZATION, CONNECTION, LOCATION, RETRY_AFTER, SEC_WEBSOCKET_ACCEPT, SEC_WEBSOCKET_KEY,
    UPGRADE,
};
use http::{HeaderMap, Method, Request, Response, StatusCode, Uri};
use http_body::Frame;
use http_body_util::{BodyExt, StreamBody};
use hyper::body::Incoming;
use hyper::service::service_fn;
use hyper_util::rt::TokioIo;
use mokly_link::channel::{BodyError, LinkBody};
use mokly_link::host::{Host, HostConnection, LinkHost};
use mokly_link::socket;
use ring::digest::{SHA1_FOR_LEGACY_USE_ONLY, digest};
use serde_json::json;
use tokio::sync::{mpsc, oneshot};

use super::http::{Server, full, listen};

pub(super) const CODE: &str = "one-use-secret";
pub(super) const TOKEN: &str = "my-link+secret=";

pub(super) enum ExchangeReply {
    Accept,
    AcceptAfter(oneshot::Receiver<()>),
    Status(u16, Option<&'static str>),
    Redirect,
    Invalid,
    Oversized,
    HangingBody,
    Disconnect,
}

pub(super) enum UpgradeReply {
    Open,
    Refused(u16, Option<&'static str>),
}

pub(super) struct Captured {
    pub(super) method: Method,
    pub(super) uri: Uri,
    pub(super) headers: HeaderMap,
    pub(super) body: Bytes,
}

pub(super) struct TestHost {
    pub(super) endpoint: String,
    pub(super) requests: mpsc::UnboundedReceiver<Captured>,
    pub(super) opened: mpsc::UnboundedReceiver<HostConnection>,
    _server: Server,
}

impl TestHost {
    pub(super) async fn start(exchange: Vec<ExchangeReply>, upgrade: Vec<UpgradeReply>) -> Self {
        let exchange = Arc::new(Mutex::new(VecDeque::from(exchange)));
        let upgrade = Arc::new(Mutex::new(VecDeque::from(upgrade)));
        let (requests, captured) = mpsc::unbounded_channel();
        let (opened, links) = mpsc::unbounded_channel();
        let server = listen(service_fn(move |request: Request<Incoming>| {
            let exchange = exchange.clone();
            let upgrade = upgrade.clone();
            let requests = requests.clone();
            let opened = opened.clone();
            async move {
                let host = request
                    .headers()
                    .get("host")
                    .unwrap()
                    .to_str()
                    .unwrap()
                    .to_owned();
                let upgrade_request = request.uri().path() == "/link";
                if upgrade_request {
                    let key = request.headers()[SEC_WEBSOCKET_KEY].to_str().unwrap();
                    let upgrade_key = STANDARD.encode(digest(
                        &SHA1_FOR_LEGACY_USE_ONLY,
                        format!("{key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11").as_bytes(),
                    ));
                    let mut request = request;
                    let upgraded = hyper::upgrade::on(&mut request);
                    capture(request, &requests).await?;
                    let reply = upgrade.lock().unwrap().pop_front();
                    if matches!(reply, Some(UpgradeReply::Open)) {
                        tokio::spawn(async move {
                            let io = upgraded.await.unwrap();
                            let machine = LinkHost
                                .connect(socket::server(TokioIo::new(io)))
                                .await
                                .unwrap();
                            let _ = opened.send(machine);
                        });
                        return Ok(Response::builder()
                            .status(StatusCode::SWITCHING_PROTOCOLS)
                            .header(UPGRADE, "websocket")
                            .header(CONNECTION, "Upgrade")
                            .header(SEC_WEBSOCKET_ACCEPT, upgrade_key)
                            .body(full(""))
                            .unwrap());
                    }
                    return Ok(match reply {
                        Some(UpgradeReply::Refused(code, wait)) => status(code, wait),
                        _ => status(409, None),
                    });
                }

                capture(request, &requests).await?;
                let reply = exchange.lock().unwrap().pop_front();
                match reply {
                    Some(ExchangeReply::Accept) => Ok(accepted(&host)),
                    Some(ExchangeReply::AcceptAfter(ready)) => {
                        ready.await.unwrap();
                        Ok(accepted(&host))
                    }
                    Some(ExchangeReply::Status(code, wait)) => Ok(status(code, wait)),
                    Some(ExchangeReply::Redirect) => Ok(Response::builder()
                        .status(StatusCode::TEMPORARY_REDIRECT)
                        .header(LOCATION, "/redirected")
                        .body(full("private response"))
                        .unwrap()),
                    Some(ExchangeReply::Invalid) => {
                        Ok(Response::new(full("malformed private response")))
                    }
                    Some(ExchangeReply::Oversized) => Ok(Response::new(
                        StreamBody::new(stream::iter([
                            Ok(Frame::data(exchange_answer(&host))),
                            Ok(Frame::data(Bytes::from(vec![b' '; 64 * 1024]))),
                        ]))
                        .boxed_unsync(),
                    )),
                    Some(ExchangeReply::HangingBody) => Ok(Response::new(
                        StreamBody::new(
                            stream::once(async { Ok(Frame::data(Bytes::from_static(b"{"))) })
                                .chain(stream::pending()),
                        )
                        .boxed_unsync(),
                    )),
                    Some(ExchangeReply::Disconnect) => {
                        Err(std::io::Error::other("socket disconnected").into())
                    }
                    None => Ok(status(409, None)),
                }
            }
        }))
        .await;
        Self {
            endpoint: format!("http://{}/exchange%2Fpath?key=a=b", server.address),
            requests: captured,
            opened: links,
            _server: server,
        }
    }
}

fn status(code: u16, wait: Option<&str>) -> Response<LinkBody> {
    let mut response = Response::builder()
        .status(code)
        .header("x-private", "private header");
    if let Some(wait) = wait {
        response = response.header(RETRY_AFTER, wait);
    }
    response.body(full("private response")).unwrap()
}

fn accepted(authority: &str) -> Response<LinkBody> {
    Response::new(full(exchange_answer(authority)))
}

fn exchange_answer(authority: &str) -> Bytes {
    Bytes::from(
        json!({
            "linkToken": TOKEN,
            "linkUrl": format!("ws://{authority}/link"),
            "hostOrigin": "https://host.example",
            "viewerUrl": format!("https://viewer.example/{CODE}/my-link%2Bsecret%3d"),
        })
        .to_string(),
    )
}

async fn capture(
    request: Request<Incoming>,
    events: &mpsc::UnboundedSender<Captured>,
) -> Result<(), BodyError> {
    let (parts, body) = request.into_parts();
    let bytes = body.collect().await?.to_bytes();
    let _ = events.send(Captured {
        method: parts.method,
        uri: parts.uri,
        headers: parts.headers,
        body: bytes,
    });
    Ok(())
}

pub(super) fn assert_bearer(upgrade: &Captured) {
    assert_eq!(upgrade.method, Method::GET);
    assert_eq!(upgrade.uri, "/link");
    assert_eq!(upgrade.headers[AUTHORIZATION], format!("Bearer {TOKEN}"));
}
