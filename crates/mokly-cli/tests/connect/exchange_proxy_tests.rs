//! The route of the connect code while the environment names a proxy.

use std::fs;
use std::path::PathBuf;

use http::Method;
use tempfile::TempDir;
use tokio::process::Command;
use tokio::sync::mpsc::error::TryRecvError;

use super::failure_tests::{CHECKOUT, command, write};
use super::host::{CODE, ExchangeReply, TestHost};
use super::http::guarded;

/// A committed checkout and a home, below one folder that a test owns.
struct Folders {
    _temporary: TempDir,
    root: PathBuf,
}

impl Folders {
    fn new() -> Self {
        let temporary = TempDir::new().unwrap();
        let root = fs::canonicalize(temporary.path()).unwrap();
        fs::create_dir(root.join("home")).unwrap();
        write(&CHECKOUT, &root.join("checkout"));
        Self {
            _temporary: temporary,
            root,
        }
    }

    fn connect(&self, endpoint: &str) -> Command {
        let mut command = Command::from(command(
            &self.root.join("checkout"),
            &self.root.join("home"),
            endpoint,
            &self.root,
        ));
        command.kill_on_drop(true);
        command
    }
}

#[tokio::test]
async fn connect_sends_the_code_for_a_loopback_endpoint_past_the_environment_proxy() {
    guarded(async {
        let folders = Folders::new();
        for (host_name, variable) in [
            ("127.0.0.1", "HTTP_PROXY"),
            ("127.0.0.1", "ALL_PROXY"),
            ("localhost", "HTTP_PROXY"),
        ] {
            let mut host =
                TestHost::start(vec![ExchangeReply::Status(403, None)], Vec::new()).await;
            let mut proxy =
                TestHost::start(vec![ExchangeReply::Status(403, None)], Vec::new()).await;
            let output = folders
                .connect(&host.endpoint.replacen("127.0.0.1", host_name, 1))
                .env(variable, origin(&proxy))
                .output()
                .await
                .unwrap();
            let case = format!("{variable} for {host_name}");
            assert!(
                matches!(proxy.requests.try_recv(), Err(TryRecvError::Empty)),
                "the proxy got a request: {case}"
            );
            assert_eq!(
                String::from_utf8(output.stderr).unwrap(),
                "[mokly/connect-refused] The host refused the exchange with status 403.\n",
                "{case}"
            );
            let exchange = host.requests.try_recv().unwrap();
            assert_eq!(exchange.method, Method::POST, "{case}");
            assert!(
                String::from_utf8(exchange.body.to_vec())
                    .unwrap()
                    .contains(CODE),
                "{case}"
            );
        }
    })
    .await;
}

#[tokio::test]
async fn connect_opens_a_tunnel_through_the_environment_proxy_for_an_https_endpoint() {
    guarded(async {
        let folders = Folders::new();
        for host in ["host.example", "127.0.0.1"] {
            let mut proxy = TestHost::start(Vec::new(), Vec::new()).await;
            // Connect tries again after a proxy that opens no tunnel, so the drop ends it.
            let _connect = folders
                .connect(&format!("https://{host}/exchange"))
                .env("HTTPS_PROXY", origin(&proxy))
                .spawn()
                .unwrap();
            let tunnel = proxy.requests.recv().await.unwrap();
            assert_eq!(tunnel.method, Method::CONNECT, "{host}");
            assert_eq!(tunnel.uri, format!("{host}:443").as_str());
            assert!(tunnel.body.is_empty(), "{host}");
        }
    })
    .await;
}

fn origin(proxy: &TestHost) -> String {
    let url = reqwest::Url::parse(&proxy.endpoint).unwrap();
    url.origin().ascii_serialization()
}
