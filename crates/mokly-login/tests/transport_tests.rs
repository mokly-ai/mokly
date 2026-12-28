//! The two clients of a command stop at a redirect, also at one that would change the route.

use std::convert::Infallible;
use std::env;
use std::process::Command;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

use http_body_util::Empty;
use hyper::body::Bytes;
use hyper::header::LOCATION;
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper::{Response, StatusCode};
use hyper_util::rt::TokioIo;
use mokly_login::{DirectLoopback, HttpClients};
use tokio::net::TcpListener;
use tokio::task;
use url::Url;

const TEST: &str = "a_redirect_between_a_loopback_url_and_another_host_is_not_followed";
/// The URL that the child process of the test requests.
const CHILD_URL: &str = "MOKLY_TEST_REDIRECT_URL";
/// A host that only the proxy of a case can reach.
const REMOTE: &str = "http://receiver.invalid/";

/// The client of the environment proxies reads the variables of its process, so a child process
/// makes the request of each case. The proxy is the server that stands for the remote host.
#[tokio::test]
async fn a_redirect_between_a_loopback_url_and_another_host_is_not_followed() {
    if let Ok(url) = env::var(CHILD_URL) {
        let clients =
            HttpClients::new(DirectLoopback::HttpAndHttps, Duration::from_secs(10)).unwrap();
        let url = Url::parse(&url).unwrap();
        let response = clients.client(&url).post(url).send().await.unwrap();
        assert_eq!(response.status(), StatusCode::TEMPORARY_REDIRECT);
        return;
    }
    for from_loopback in [true, false] {
        let (target_origin, target) = redirecting(None).await;
        let location = if from_loopback {
            REMOTE
        } else {
            &target_origin
        };
        let (origin, requests) = redirecting(Some(location.to_owned())).await;
        let (url, proxy) = if from_loopback {
            (origin, target_origin)
        } else {
            (REMOTE.to_owned(), origin)
        };
        let output = task::spawn_blocking(move || {
            Command::new(env::current_exe().unwrap())
                .args([TEST, "--exact"])
                .env(CHILD_URL, url)
                .env("HTTP_PROXY", &proxy)
                .env("http_proxy", &proxy)
                .env_remove("NO_PROXY")
                .env_remove("no_proxy")
                .output()
                .unwrap()
        })
        .await
        .unwrap();
        let text = String::from_utf8_lossy(&output.stdout);
        assert!(
            output.status.success() && text.contains("1 passed"),
            "{output:?}"
        );
        assert_eq!(requests.load(Ordering::Relaxed), 1, "{from_loopback}");
        assert_eq!(target.load(Ordering::Relaxed), 0, "{from_loopback}");
    }
}

/// Count each request, and answer it with 307 to `location`, or with 200.
async fn redirecting(location: Option<String>) -> (String, Arc<AtomicUsize>) {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let origin = format!("http://{}/", listener.local_addr().unwrap());
    let requests = Arc::new(AtomicUsize::new(0));
    let counted = requests.clone();
    tokio::spawn(async move {
        while let Ok((stream, _)) = listener.accept().await {
            let service = service_fn(|_| {
                counted.fetch_add(1, Ordering::Relaxed);
                let mut response = Response::new(Empty::<Bytes>::new());
                if let Some(location) = &location {
                    *response.status_mut() = StatusCode::TEMPORARY_REDIRECT;
                    let headers = response.headers_mut();
                    headers.insert(LOCATION, location.parse().unwrap());
                }
                async { Ok::<_, Infallible>(response) }
            });
            let _ = http1::Builder::new()
                .keep_alive(false)
                .serve_connection(TokioIo::new(stream), service)
                .await;
        }
    });
    (origin, requests)
}
