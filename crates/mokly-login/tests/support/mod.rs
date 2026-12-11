//! OAuth route double and browser actions at the public interaction boundary.

use std::collections::BTreeMap;
use std::convert::Infallible;
use std::sync::Mutex;

use async_trait::async_trait;
use http_body_util::{BodyExt, Full};
use hyper::body::{Bytes, Incoming};
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper::{Method, Request, Response, StatusCode};
use hyper_util::rt::TokioIo;
use mokly_login::{Interaction, Receiver, Result};
use serde_json::json;
use tokio::net::TcpListener;
use tokio::sync::{Barrier, mpsc};
use tokio::task::JoinHandle;
use url::{Url, form_urlencoded};

type Fields = BTreeMap<String, String>;

pub struct Server {
    pub receiver: Receiver,
    forms: mpsc::UnboundedReceiver<Fields>,
    task: JoinHandle<()>,
}

impl Server {
    pub async fn start(wrong_issuer: bool) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let origin = format!("http://{address}");
        let receiver = Receiver::resolve(Some(&origin), None).unwrap();
        let auth_endpoint = format!("http://localhost:{}/authorize", address.port());
        let discovery = json!({
            "issuer": if wrong_issuer { "https://another.example.com" } else { &origin },
            "authorization_endpoint": auth_endpoint,
            "token_endpoint": format!("{origin}/tokens"),
            "revocation_endpoint": format!("{origin}/revoke"),
        })
        .to_string();
        let (record, forms) = mpsc::unbounded_channel();
        let task = tokio::spawn(async move {
            while let Ok((stream, _)) = listener.accept().await {
                let record = record.clone();
                let discovery = discovery.clone();
                tokio::spawn(async move {
                    let service = service_fn(move |request| {
                        let discovery = discovery.clone();
                        let record = record.clone();
                        async move { Ok::<_, Infallible>(respond(request, discovery, record).await) }
                    });
                    let _ = http1::Builder::new()
                        .keep_alive(false)
                        .serve_connection(TokioIo::new(stream), service)
                        .await;
                });
            }
        });
        Self {
            receiver,
            forms,
            task,
        }
    }

    pub async fn next_form(&mut self) -> Fields {
        self.forms.recv().await.unwrap()
    }

    pub fn no_form_arrived(&mut self) -> bool {
        matches!(self.forms.try_recv(), Err(mpsc::error::TryRecvError::Empty))
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        self.task.abort();
    }
}

async fn respond(
    request: Request<Incoming>,
    discovery: String,
    record: mpsc::UnboundedSender<Fields>,
) -> Response<Full<Bytes>> {
    let (status, body) = match (request.method(), request.uri().path()) {
        (&Method::GET, "/.well-known/oauth-authorization-server") => (StatusCode::OK, discovery),
        (&Method::POST, "/tokens" | "/revoke") => {
            let revoke = request.uri().path() == "/revoke";
            assert_eq!(
                request.headers()["content-type"],
                "application/x-www-form-urlencoded",
            );
            let data = request.into_body().collect().await.unwrap().to_bytes();
            let fields: Fields = form_urlencoded::parse(&data).into_owned().collect();
            let suffix = match fields.get("grant_type").map(String::as_str) {
                Some("authorization_code") => "first",
                Some("refresh_token") => "next",
                _ => "",
            };
            record.send(fields).unwrap();
            if revoke {
                (StatusCode::SERVICE_UNAVAILABLE, String::new())
            } else {
                (StatusCode::OK, token_response(suffix))
            }
        }
        _ => (StatusCode::NOT_FOUND, String::new()),
    };
    Response::builder()
        .status(status)
        .header("content-type", "application/json")
        .body(Full::new(Bytes::from(body)))
        .unwrap()
}

fn token_response(suffix: &str) -> String {
    json!({
        "access_token": format!("access-{suffix}"),
        "refresh_token": format!("refresh-{suffix}"),
        "expires_in": 3600,
        "token_type": "Bearer",
        "scope": "projects:read publications:read publish",
        "account": "operator@example.com",
        "login_expires_at": "2027-12-11T12:00:00Z",
    })
    .to_string()
}

pub fn requested_parameters(url: &Url) -> Fields {
    url.query_pairs().into_owned().collect()
}

pub enum Flow {
    Loopback,
    Denied,
    Both,
    None,
}

pub struct Browser {
    flow: Flow,
    authorization: Mutex<Option<Url>>,
    callback_page: Mutex<Option<JoinHandle<String>>>,
    both_paths: Barrier,
}

impl Browser {
    pub fn new(flow: Flow) -> Self {
        Self {
            flow,
            authorization: Mutex::new(None),
            callback_page: Mutex::new(None),
            both_paths: Barrier::new(2),
        }
    }

    pub fn authorization(&self) -> Url {
        self.authorization.lock().unwrap().clone().unwrap()
    }

    pub async fn page(&self) -> String {
        let page = self.callback_page.lock().unwrap().take().unwrap();
        page.await.unwrap()
    }
}

#[async_trait]
impl Interaction for Browser {
    fn is_terminal(&self) -> bool {
        matches!(self.flow, Flow::Both)
    }

    async fn open_browser(&self, url: &Url) -> bool {
        match self.flow {
            Flow::Loopback | Flow::Denied => {
                *self.authorization.lock().unwrap() = Some(url.clone());
                *self.callback_page.lock().unwrap() = Some(tokio::spawn(browser_callback(
                    url.clone(),
                    matches!(self.flow, Flow::Denied),
                )));
            }
            Flow::Both => {
                self.both_paths.wait().await;
            }
            Flow::None => panic!("discovery failure must stop sign-in before browser launch"),
        }
        true
    }

    async fn paste_code(&self, url: &Url, fallback: bool) -> Result<String> {
        assert!(matches!(self.flow, Flow::Both));
        assert!(fallback);
        *self.authorization.lock().unwrap() = Some(url.clone());
        self.both_paths.wait().await;
        Ok("pasted-code".to_owned())
    }
}

async fn browser_callback(url: Url, denial: bool) -> String {
    let query = requested_parameters(&url);
    let mut redirect = Url::parse(&query["redirect_uri"]).unwrap();
    let client = reqwest::Client::new();
    redirect.set_query(Some("code=wrong-code&state=wrong-state"));
    assert_eq!(
        client.get(redirect.clone()).send().await.unwrap().status(),
        StatusCode::BAD_REQUEST,
    );
    redirect.set_query(None);
    let result = if denial {
        ("error", "access_denied")
    } else {
        ("code", "browser-code")
    };
    redirect
        .query_pairs_mut()
        .extend_pairs([result, ("state", &query["state"])]);
    let response = client.get(redirect).send().await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(response.headers()["cache-control"], "no-store");
    response.text().await.unwrap()
}
