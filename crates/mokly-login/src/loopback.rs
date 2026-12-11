//! The browser return listener, bound only to the selected loopback port.

use std::convert::Infallible;
use std::net::{Ipv4Addr, SocketAddrV4};
use std::time::Duration;

use http_body_util::Full;
use hyper::body::{Bytes, Incoming};
use hyper::header::{
    CACHE_CONTROL, CONTENT_SECURITY_POLICY, CONTENT_TYPE, HOST, HeaderValue, REFERRER_POLICY,
};
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper::{Method, Request, Response, StatusCode};
use hyper_util::rt::TokioIo;
use tokio::net::TcpListener;
use tokio::sync::mpsc;
use tokio::time::timeout;
use url::{Url, form_urlencoded};

use crate::{Error, Result};

const CALLBACK: &str = "/callback";
const PAGE: &str = concat!(
    "<!doctype html><html lang=\"en\"><meta charset=\"utf-8\">",
    "<meta name=\"viewport\" content=\"width=device-width\">",
    "<title>Mokly sign-in</title><h1>Return to the terminal</h1>",
    "<p>You can close this tab.</p></html>",
);

pub(crate) struct Loopback {
    listener: TcpListener,
    authority: String,
    pub(crate) url: Url,
}

impl Loopback {
    pub(crate) async fn bind() -> Result<Self> {
        let address = SocketAddrV4::new(Ipv4Addr::LOCALHOST, 0);
        let Ok(listener) = TcpListener::bind(address).await else {
            return Err(Error::Loopback);
        };
        let Ok(address) = listener.local_addr() else {
            return Err(Error::Loopback);
        };
        let Ok(url) = Url::parse(&format!("http://{address}{CALLBACK}")) else {
            return Err(Error::Loopback);
        };
        Ok(Self {
            listener,
            authority: address.to_string(),
            url,
        })
    }

    pub(crate) async fn receive(&self, state: &str) -> Result<String> {
        loop {
            let Ok((stream, _)) = self.listener.accept().await else {
                return Err(Error::Loopback);
            };
            let (returned, mut result) = mpsc::channel(1);
            let returned = &returned;
            let service = service_fn(|request: Request<Incoming>| async move {
                let response = match callback(&request, &self.authority, state) {
                    Some(value) => {
                        let _ = returned.try_send(value);
                        page(StatusCode::OK, PAGE)
                    }
                    None => page(StatusCode::BAD_REQUEST, "Invalid sign-in callback."),
                };
                Ok::<_, Infallible>(response)
            });
            let connection = http1::Builder::new()
                .keep_alive(false)
                .serve_connection(TokioIo::new(stream), service);
            let _ = timeout(Duration::from_secs(5), connection).await;
            if let Ok(value) = result.try_recv() {
                return value;
            }
        }
    }
}

fn callback(request: &Request<Incoming>, authority: &str, state: &str) -> Option<Result<String>> {
    if request.method() != Method::GET
        || request.uri().path() != CALLBACK
        || request.headers().get(HOST)?.as_bytes() != authority.as_bytes()
    {
        return None;
    }
    let mut matched_state = None;
    let mut code = None;
    let mut error = None;
    for (key, value) in form_urlencoded::parse(request.uri().query()?.as_bytes()) {
        let field = match key.as_ref() {
            "state" => &mut matched_state,
            "code" => &mut code,
            "error" => &mut error,
            _ => continue,
        };
        if field.replace(value).is_some() {
            return None;
        }
    }
    if matched_state.as_deref() != Some(state) {
        return None;
    }
    match (code, error) {
        (Some(code), None) if !code.is_empty() => Some(Ok(code.into_owned())),
        (None, Some(error)) if !error.is_empty() => {
            Some(Err(Error::Authorization(error.into_owned())))
        }
        _ => None,
    }
}

fn page(status: StatusCode, body: &'static str) -> Response<Full<Bytes>> {
    let mut response = Response::new(Full::new(Bytes::from_static(body.as_bytes())));
    *response.status_mut() = status;
    let headers = response.headers_mut();
    headers.insert(
        CONTENT_TYPE,
        HeaderValue::from_static("text/html; charset=utf-8"),
    );
    headers.insert(CACHE_CONTROL, HeaderValue::from_static("no-store"));
    headers.insert(REFERRER_POLICY, HeaderValue::from_static("no-referrer"));
    headers.insert(
        CONTENT_SECURITY_POLICY,
        HeaderValue::from_static("default-src 'none'"),
    );
    response
}
