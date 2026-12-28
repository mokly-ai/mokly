//! Loopback receiver that records the OAuth, project lookup and upload requests.

use std::collections::BTreeMap;
use std::convert::Infallible;
use std::fs;
use std::net::{IpAddr, Ipv4Addr};
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

use bytes::Bytes;
use http_body_util::{BodyExt, Full};
use hyper::body::Incoming;
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper::{Method, Request, Response};
use hyper_util::rt::TokioIo;
use serde_json::{Value, json};
use tokio::net::TcpListener;
use tokio::sync::Semaphore;
use tokio::task::JoinHandle;
use url::form_urlencoded;

type Fields = BTreeMap<String, String>;

#[derive(Clone)]
pub(super) struct Received {
    pub(super) method: String,
    pub(super) target: String,
    pub(super) authorization: Option<String>,
    form: Bytes,
}

impl Received {
    pub(super) fn assert_discovery(&self) {
        assert_eq!(self.target, "/.well-known/oauth-authorization-server");
        assert_eq!(self.method, "GET");
        assert_eq!(self.authorization, None);
    }

    pub(super) fn assert_refresh(&self, refresh_token: &str) {
        assert_eq!(self.target, "/oauth/token");
        assert_eq!(self.method, "POST");
        assert_eq!(self.authorization, None);
        let form: Fields = form_urlencoded::parse(&self.form).into_owned().collect();
        assert_eq!(
            form,
            Fields::from([
                ("client_id".into(), "mokly-cli".into()),
                ("grant_type".into(), "refresh_token".into()),
                ("refresh_token".into(), refresh_token.into()),
            ])
        );
    }

    pub(super) fn assert_lookup(&self, credential: &str) {
        assert_eq!(self.method, "GET");
        assert_eq!(self.authorization, Some(format!("Bearer {credential}")));
        let (path, query) = self.target.split_once('?').unwrap();
        assert_eq!(path, "/v1/publish-targets");
        let query: Fields = form_urlencoded::parse(query.as_bytes())
            .into_owned()
            .collect();
        assert_eq!(
            query,
            Fields::from([
                ("repository".into(), "git.example.com/Group/Design".into()),
                ("configPath".into(), "tools/mokly.config.json".into()),
            ])
        );
    }
}

pub(super) struct Pause {
    reached: Semaphore,
    released: Semaphore,
}

impl Pause {
    pub(super) fn new() -> Self {
        Self {
            reached: Semaphore::new(0),
            released: Semaphore::new(0),
        }
    }

    pub(super) async fn reached(&self) {
        self.reached.acquire().await.unwrap().forget();
    }

    pub(super) fn release(&self) {
        self.released.add_permits(1);
    }

    async fn wait(&self) {
        self.reached.add_permits(1);
        self.released.acquire().await.unwrap().forget();
    }
}

#[derive(Default)]
pub(super) struct Route {
    pub(super) localhost: bool,
    pub(super) address: Option<IpAddr>,
    pub(super) targets: Vec<Value>,
    pub(super) discovery_pause: Option<Arc<Pause>>,
    pub(super) refresh_pause: Option<Arc<Pause>>,
    pub(super) refuse_refresh: bool,
    pub(super) refuse_plan_with: Vec<&'static str>,
    pub(super) change_at_lookup: Option<PathBuf>,
    pub(super) complete: Option<Value>,
    pub(super) complete_status: Option<u16>,
}

pub(super) struct Receiver {
    pub(super) origin: String,
    requests: Arc<Mutex<Vec<Received>>>,
    connections: Arc<AtomicUsize>,
    task: JoinHandle<()>,
}

impl Receiver {
    pub(super) async fn start(route: Route) -> Self {
        let address = route.address.unwrap_or(Ipv4Addr::LOCALHOST.into());
        let listener = TcpListener::bind((address, 0)).await.unwrap();
        let address = listener.local_addr().unwrap();
        let origin = if route.localhost {
            format!("http://localhost:{}", address.port())
        } else {
            format!("http://{address}")
        };
        let requests = Arc::new(Mutex::new(Vec::new()));
        let recording = requests.clone();
        let connections = Arc::new(AtomicUsize::new(0));
        let accepted = connections.clone();
        let base = origin.clone();
        let route = Arc::new(route);
        let task = tokio::spawn(async move {
            while let Ok((stream, _)) = listener.accept().await {
                accepted.fetch_add(1, Ordering::SeqCst);
                let recording = recording.clone();
                let base = base.clone();
                let route = route.clone();
                let service = service_fn(move |request| {
                    let recording = recording.clone();
                    let base = base.clone();
                    let route = route.clone();
                    async move { Ok::<_, Infallible>(respond(request, &recording, &base, &route).await) }
                });
                let _ = http1::Builder::new()
                    .keep_alive(false)
                    .serve_connection(TokioIo::new(stream), service)
                    .await;
            }
        });
        Self {
            origin,
            requests,
            connections,
            task,
        }
    }

    /// Counts each accepted connection, also one that sends no HTTP request.
    pub(super) fn connections(&self) -> usize {
        self.connections.load(Ordering::SeqCst)
    }

    pub(super) fn requests(&self) -> Vec<Received> {
        self.requests.lock().unwrap().clone()
    }
}

impl Drop for Receiver {
    fn drop(&mut self) {
        self.task.abort();
    }
}

pub(super) fn target(slug: &str, plan: &str) -> Value {
    let (workspace, project) = slug.split_once('/').unwrap();
    json!({"workspaceSlug": workspace, "projectSlug": project, "planUrl": plan})
}

async fn respond(
    request: Request<Incoming>,
    recording: &Mutex<Vec<Received>>,
    origin: &str,
    route: &Route,
) -> Response<Full<Bytes>> {
    let (parts, body) = request.into_parts();
    let body = body.collect().await.unwrap().to_bytes();
    let authorization = parts
        .headers
        .get("authorization")
        .map(|value| value.to_str().unwrap().to_owned());
    let path = parts.uri.path();
    let plan = parts.method == Method::POST
        && (path.starts_with("/plan/") || (path == "/" && parts.uri.query().is_some()));
    recording.lock().unwrap().push(Received {
        method: parts.method.to_string(),
        target: parts.uri.to_string(),
        authorization: authorization.clone(),
        form: if path == "/oauth/token" {
            body.clone()
        } else {
            Bytes::new()
        },
    });
    let pause = match path {
        "/.well-known/oauth-authorization-server" => &route.discovery_pause,
        "/oauth/token" => &route.refresh_pause,
        _ => &None,
    };
    if let Some(pause) = pause {
        pause.wait().await;
    }
    let (status, response) = match path {
        "/.well-known/oauth-authorization-server" => (
            200,
            json!({
                "issuer": origin,
                "authorization_endpoint": format!("{origin}/oauth/authorize"),
                "token_endpoint": format!("{origin}/oauth/token"),
                "revocation_endpoint": format!("{origin}/oauth/revoke"),
            }),
        ),
        "/oauth/token" if route.refuse_refresh => (
            400,
            json!({"error":"invalid_grant", "error_description":"old-refresh"}),
        ),
        "/oauth/token" => {
            let next = form_urlencoded::parse(&body)
                .any(|(name, value)| name == "refresh_token" && value == "new-refresh");
            let (access, refresh) = if next {
                ("retry-access", "retry-refresh")
            } else {
                ("new-access", "new-refresh")
            };
            (
                200,
                json!({"access_token":access, "refresh_token":refresh, "token_type":"Bearer"}),
            )
        }
        "/v1/publish-targets" => {
            if let Some(path) = &route.change_at_lookup {
                fs::write(path, "changed after lookup").unwrap();
            }
            let mut targets = route.targets.clone();
            for target in &mut targets {
                let plan = target["planUrl"].as_str().unwrap();
                if plan.starts_with('/') {
                    target["planUrl"] = json!(format!("{origin}{plan}"));
                }
            }
            (200, json!({"targets":targets}))
        }
        _ if plan
            && authorization
                .as_deref()
                .is_some_and(|value| route.refuse_plan_with.contains(&value)) =>
        {
            (401, json!({}))
        }
        _ if plan && route.complete.is_some() => (
            200,
            json!({
                "schemaVersion": 1,
                "upload": {"id": "fixture", "expiresAt": "2099-01-01T00:00:00.000Z"},
                "missing": [],
                "blobUrl": format!("{origin}/blobs/{{sha256}}"),
                "completeUrl": format!("{origin}/complete"),
            }),
        ),
        "/complete" => (
            route.complete_status.unwrap_or(201),
            route.complete.clone().unwrap(),
        ),
        _ => (404, json!({})),
    };
    Response::builder()
        .status(status)
        .header("content-type", "application/json")
        .body(Full::new(Bytes::from(response.to_string())))
        .unwrap()
}
