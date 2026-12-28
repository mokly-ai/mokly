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
use url::Url;

/// An IPv4-mapped address reaches this computer, but the route rule counts it as remote.
const REMOTE: &str = "[::ffff:127.0.0.1]";

const TEST: &str = "a_redirect_between_a_loopback_url_and_another_host_is_not_followed";
const IN_CHILD: &str = "MOKLY_TEST_REDIRECT_CHILD";

/// The client of the environment proxies reads the variables of its process, so the test runs
/// in a child process that uses no proxy of the developer or of the system for its hosts.
#[tokio::test]
async fn a_redirect_between_a_loopback_url_and_another_host_is_not_followed() {
    if env::var_os(IN_CHILD).is_none() {
        let mut child = Command::new(env::current_exe().unwrap());
        child.args([TEST, "--exact"]).env(IN_CHILD, "1");
        for variable in ["NO_PROXY", "no_proxy"] {
            child.env(variable, "127.0.0.1,::ffff:127.0.0.1");
        }
        let output = child.output().unwrap();
        let text = String::from_utf8_lossy(&output.stdout);
        assert!(
            output.status.success() && text.contains("1 passed"),
            "{output:?}"
        );
        return;
    }
    for (from, to) in [("127.0.0.1", REMOTE), (REMOTE, "127.0.0.1")] {
        let (target_port, target) = redirecting(None).await;
        let (port, requests) = redirecting(Some(format!("http://{to}:{target_port}/"))).await;
        let clients =
            HttpClients::new(DirectLoopback::HttpAndHttps, Duration::from_secs(10)).unwrap();
        let url = Url::parse(&format!("http://{from}:{port}/")).unwrap();
        let response = clients.client(&url).post(url).send().await.unwrap();
        assert_eq!(response.status(), StatusCode::TEMPORARY_REDIRECT, "{from}");
        assert_eq!(requests.load(Ordering::Relaxed), 1, "{from}");
        assert_eq!(target.load(Ordering::Relaxed), 0, "{from}");
    }
}

/// Count each request, and answer it with 307 to `location`, or with 200.
async fn redirecting(location: Option<String>) -> (u16, Arc<AtomicUsize>) {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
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
    (port, requests)
}
