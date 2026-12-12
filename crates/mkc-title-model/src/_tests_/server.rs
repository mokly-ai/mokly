//! A loopback HTTP server that records one title call and answers it, or holds it unanswered.

#![allow(clippy::unwrap_used, clippy::expect_used)]

use std::sync::mpsc;
use std::thread;

use serde_json::Value;
use tiny_http::{Header, Request, Response, Server, StatusCode};

/// What one title call carried.
pub(crate) struct Recorded {
    pub(crate) method: String,
    pub(crate) path: String,
    headers: Vec<(String, String)>,
    pub(crate) body: Value,
}

impl Recorded {
    /// The value of a header, by its name in any case.
    pub(crate) fn header(&self, name: &str) -> Option<&str> {
        self.headers
            .iter()
            .find(|(field, _)| field.eq_ignore_ascii_case(name))
            .map(|(_, value)| value.as_str())
    }
}

/// A server that answers one call with `status`, `headers` and `body`. Returns its origin and
/// the thread that returns the recorded call.
pub(crate) fn answer_once(
    status: u16,
    headers: &[(&'static str, &'static str)],
    body: &'static str,
) -> (String, thread::JoinHandle<Recorded>) {
    let server = Server::http("127.0.0.1:0").unwrap();
    let origin = format!("http://{}", server.server_addr().to_ip().unwrap());
    let headers = headers.to_vec();
    let thread = thread::spawn(move || {
        let mut request = server.recv().unwrap();
        let recorded = record(&mut request);
        let mut response = Response::from_string(body).with_status_code(StatusCode(status));
        for (name, value) in headers {
            response.add_header(Header::from_bytes(name, value).unwrap());
        }
        request.respond(response).unwrap();
        recorded
    });
    (origin, thread)
}

/// A server that takes one call and sends no answer until `release` gets a message.
pub(crate) fn hold_once() -> (String, mpsc::Sender<()>, thread::JoinHandle<()>) {
    let server = Server::http("127.0.0.1:0").unwrap();
    let origin = format!("http://{}", server.server_addr().to_ip().unwrap());
    let (release, released) = mpsc::channel();
    let thread = thread::spawn(move || {
        let _held = server.recv().unwrap();
        released.recv().unwrap();
    });
    (origin, release, thread)
}

fn record(request: &mut Request) -> Recorded {
    let mut body = String::new();
    request.as_reader().read_to_string(&mut body).unwrap();
    Recorded {
        method: request.method().to_string(),
        path: request.url().to_owned(),
        headers: request
            .headers()
            .iter()
            .map(|header| {
                (
                    header.field.as_str().as_str().to_owned(),
                    header.value.as_str().to_owned(),
                )
            })
            .collect(),
        body: serde_json::from_str(&body).unwrap(),
    }
}
