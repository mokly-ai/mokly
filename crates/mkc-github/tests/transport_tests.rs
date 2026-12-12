//! The bounded reqwest transport against a loopback server that answers once.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::thread::{self, JoinHandle};

use mkc_github::transport::{HttpFactory, ReqwestFactory};
use mkc_github_interface::error::{Error, Result};
use mkc_github_interface::http::{Endpoint, Method, Request, Response};

/// The response size bound of the GitHub App provider contract.
const BOUND: usize = 8 * 1024 * 1024;

/// Answer one request with a body of `length` bytes, then close the connection.
///
/// The client stops reading past the bound, so a refused write is ignored.
fn serve_once(length: usize) -> (String, JoinHandle<()>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let origin = format!("http://{}", listener.local_addr().unwrap());
    let server = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut reader = BufReader::new(stream.try_clone().unwrap());
        let mut line = String::new();
        loop {
            line.clear();
            reader.read_line(&mut line).unwrap();
            if line == "\r\n" || line.is_empty() {
                break;
            }
        }
        let head = format!(
            "HTTP/1.1 200 OK\r\ncontent-type: application/json\r\ncontent-length: {length}\r\nconnection: close\r\n\r\n"
        );
        let body = vec![b' '; length];
        let _ = stream
            .write_all(head.as_bytes())
            .and_then(|()| stream.write_all(&body));
    });
    (origin, server)
}

fn read(length: usize) -> Result<Response> {
    let (origin, server) = serve_once(length);
    let http = ReqwestFactory.build(&origin, &origin).unwrap();
    let result = http.send(&Request {
        method: Method::Get,
        endpoint: Endpoint::Api("/repos/octocat/Hello-World/git/trees/main".to_owned()),
        credential: None,
        body: None,
    });
    server.join().unwrap();
    result
}

#[test]
fn a_response_of_eight_mib_is_read_and_a_larger_one_is_response_too_large() {
    let bounded = read(BOUND).unwrap();
    assert_eq!(bounded.status, 200);
    assert_eq!(bounded.body.len(), BOUND);
    let result = read(BOUND + 1);
    assert!(matches!(result, Err(Error::ResponseTooLarge)), "{result:?}");
}
