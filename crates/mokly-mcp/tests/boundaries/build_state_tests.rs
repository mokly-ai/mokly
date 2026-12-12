//! `HttpServe` reads the build state at its route with the index read rules.

use std::time::Duration;

use mokly_mcp::serve::{HttpServe, ServeError, ServeReader};
use mokly_model::namespace;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::TcpListener;
use tokio::task;
use tokio::time::{Instant, advance};

use super::listener::{Redirecting, Silent, origin};

#[tokio::test]
async fn a_build_state_read_returns_the_body_or_the_http_status() {
    let reader = HttpServe::new().unwrap();
    for status in [200, 404, 503] {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let origin = origin(listener.local_addr().unwrap());
        let serve = task::spawn(async move {
            let (stream, _) = listener.accept().await.unwrap();
            let mut stream = BufReader::new(stream);
            let mut request = String::new();
            stream.read_line(&mut request).await.unwrap();
            let mut header = String::new();
            loop {
                header.clear();
                assert_ne!(stream.read_line(&mut header).await.unwrap(), 0);
                if header == "\r\n" {
                    break;
                }
            }
            let response = format!(
                "HTTP/1.1 {status} Status\r\ncontent-length: 2\r\nconnection: close\r\n\r\n{{}}"
            );
            stream.write_all(response.as_bytes()).await.unwrap();
            request
        });
        let read = reader.build_state(&origin).await;
        let request = serve.await.unwrap();
        assert_eq!(
            request,
            format!("GET /{} HTTP/1.1\r\n", namespace::viewer("build.json"))
        );
        let outcome = read.map_err(|error| match error {
            ServeError::BuildStateStatus { status } => status,
            other => panic!("expected a build state status: {other}"),
        });
        let expected = if status == 200 {
            Ok(b"{}".to_vec())
        } else {
            Err(status)
        };
        assert_eq!(outcome, expected, "HTTP {status}");
    }
}

#[tokio::test]
async fn a_redirect_of_the_build_state_gives_its_status_after_one_request() {
    let serve = Redirecting::start();
    let read = HttpServe::new().unwrap().build_state(&serve.origin()).await;
    assert!(
        matches!(read, Err(ServeError::BuildStateStatus { status: 302 })),
        "{read:?}"
    );
    assert_eq!(serve.requests(), 1);
}

#[tokio::test(start_paused = true)]
async fn a_build_state_read_without_an_answer_ends_at_30_seconds() {
    let serve = Silent::bind();
    let origin = serve.origin();
    let reader = HttpServe::new().unwrap();
    let start = Instant::now();
    let read = task::spawn(async move {
        reader
            .build_state(&origin)
            .await
            .map_err(|error| error.message())
    });
    task::yield_now().await;
    advance(Duration::from_millis(29_999)).await;
    assert!(
        !read.is_finished(),
        "the build state read ended before 30 seconds"
    );
    assert_eq!(
        read.await.unwrap(),
        Err(format!(
            "Serve did not answer at {}: operation timed out.",
            serve.origin()
        ))
    );
    assert_eq!(start.elapsed(), Duration::from_secs(30));
}
