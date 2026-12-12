//! A local GitHub token endpoint that records each refresh and answers it.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;
use std::thread;

use serde_json::{Value, json};
use tiny_http::{Header, Request, Response, Server};

/// GitHub's answer to a refresh, with the new tokens `ghu_refreshed` and
/// `ghr_refreshed`.
pub(super) fn refreshed() -> Value {
    json!({
        "access_token": "ghu_refreshed",
        "expires_in": 28800,
        "refresh_token": "ghr_refreshed",
        "refresh_token_expires_in": 15897600,
        "scope": "",
        "token_type": "bearer"
    })
}

/// What one refresh request carried to the token endpoint.
#[derive(Debug, PartialEq)]
pub(super) struct Refresh {
    pub(super) path: String,
    pub(super) body: Value,
}

/// A token endpoint on a free loopback port.
pub(super) struct TokenEndpoint {
    /// The web origin of the endpoint, as `MKC_GITHUB_WEB_ORIGIN` names it.
    pub(super) origin: String,
    server: Arc<Server>,
    thread: thread::JoinHandle<Vec<Refresh>>,
}

impl TokenEndpoint {
    /// Answer each request with HTTP 200 and `answer`, as GitHub answers both
    /// a refresh and a refused grant.
    pub(super) fn start(answer: Value) -> Self {
        let server = Arc::new(Server::http("127.0.0.1:0").unwrap());
        let origin = format!("http://{}", server.server_addr().to_ip().unwrap());
        let serving = server.clone();
        let thread = thread::spawn(move || {
            serving
                .incoming_requests()
                .map(|request| respond(request, &answer))
                .collect()
        });
        Self {
            origin,
            server,
            thread,
        }
    }

    /// Stop after the requests that already arrived, and return them in order.
    pub(super) fn finish(self) -> Vec<Refresh> {
        self.server.unblock();
        self.thread.join().unwrap()
    }
}

fn respond(mut request: Request, answer: &Value) -> Refresh {
    let mut body = String::new();
    request.as_reader().read_to_string(&mut body).unwrap();
    let refresh = Refresh {
        path: request.url().to_owned(),
        body: serde_json::from_str(&body).unwrap(),
    };
    let content_type = Header::from_bytes("Content-Type", "application/json").unwrap();
    let response = Response::from_string(answer.to_string()).with_header(content_type);
    request.respond(response).unwrap();
    refresh
}
