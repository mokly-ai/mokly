//! A local provider that records each model request that reaches it.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;
use std::thread;

use tiny_http::{Header, Request, Response, Server, StatusCode};

/// What one request carried to the local provider.
#[derive(Debug, PartialEq, Eq)]
pub(super) struct Recorded {
    pub(super) path: String,
    pub(super) body: String,
    pub(super) authorization: Option<String>,
    pub(super) api_key: Option<String>,
    pub(super) beta: Option<String>,
    pub(super) user_agent: Option<String>,
}

/// A local provider on a free loopback port.
pub(super) struct Upstream {
    pub(super) origin: String,
    server: Arc<Server>,
    thread: thread::JoinHandle<Vec<Recorded>>,
}

impl Upstream {
    /// Answer each request with `status` and a JSON body with no usage until
    /// `finish`.
    pub(super) fn start(status: u16) -> Self {
        Self::answering(status, r#"{"id":"answer"}"#)
    }

    /// Answer each request with `status` and the JSON `body` until `finish`.
    pub(super) fn answering(status: u16, body: &'static str) -> Self {
        let server = Arc::new(Server::http("127.0.0.1:0").unwrap());
        let origin = format!("http://{}", server.server_addr().to_ip().unwrap());
        let serving = server.clone();
        let thread = thread::spawn(move || {
            serving
                .incoming_requests()
                .map(|request| answer(request, status, body))
                .collect()
        });
        Self {
            origin,
            server,
            thread,
        }
    }

    /// Stop after the requests that already arrived, and return them in order.
    pub(super) fn finish(self) -> Vec<Recorded> {
        self.server.unblock();
        self.thread.join().unwrap()
    }
}

fn answer(mut request: Request, status: u16, body: &str) -> Recorded {
    let mut received = String::new();
    request.as_reader().read_to_string(&mut received).unwrap();
    let recorded = Recorded {
        path: request.url().to_owned(),
        body: received,
        authorization: header_value(&request, "authorization"),
        api_key: header_value(&request, "x-api-key"),
        beta: header_value(&request, "anthropic-beta"),
        user_agent: header_value(&request, "user-agent"),
    };
    let content_type = Header::from_bytes("Content-Type", "application/json").unwrap();
    let response = Response::from_string(body)
        .with_status_code(StatusCode(status))
        .with_header(content_type);
    request.respond(response).unwrap();
    recorded
}

fn header_value(request: &Request, name: &str) -> Option<String> {
    request
        .headers()
        .iter()
        .find(|header| header.field.as_str().as_str().eq_ignore_ascii_case(name))
        .map(|header| header.value.as_str().to_owned())
}
