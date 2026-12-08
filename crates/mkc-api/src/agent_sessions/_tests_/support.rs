//! Seed members and real authentication for the agent branch and session routes.

use std::net::SocketAddr;
use std::sync::Arc;

use axum::Router;
use axum::body::{Body, to_bytes};
use axum::extract::ConnectInfo;
use axum::http::request::Builder;
use axum::http::{Method, Request, header};
use diesel::{Connection, PgConnection};
use mkc_auth::runtime::Runtime;
use mkc_config::publications::{FileStorage, PublicationSettings};
use mkc_config::secret_keys::SecretKey;
use mkc_config::settings::{Mail, Settings};
use mkc_domain::ids::{ProjectId, UserId};
use mkc_store_interface::store::{Callback, Store};
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use serde_json::{Value, json};
use tempfile::TempDir;
use unimock::Unimock;
use uuid::Uuid;

use crate::application::ConfiguredApplicationFactory;
use crate::contract::response_capture::checked;
use crate::model_gateway::composition::ModelGateway;

use super::runtime::test_runtime;
use super::seed::seed;

pub(crate) const ORIGIN: &str = "https://app.mokly.example";
pub(super) const NOW: &str = "2026-12-03T12:00:00Z";

#[derive(Clone, Copy)]
pub(crate) enum Reader {
    Owner,
    Admin,
    Member,
    Reviewer,
    DirectMember,
    DirectReviewer,
    Outsider,
    NoGitHub,
}

impl Reader {
    pub(super) const ALL: [Self; 8] = [
        Self::Owner,
        Self::Admin,
        Self::Member,
        Self::Reviewer,
        Self::DirectMember,
        Self::DirectReviewer,
        Self::Outsider,
        Self::NoGitHub,
    ];

    pub(crate) fn id(self) -> UserId {
        Uuid::from_u128(self as u128 + 1).into()
    }

    pub(crate) fn name(self) -> &'static str {
        match self {
            Self::Owner => "Workspace owner",
            Self::Admin => "Workspace admin",
            Self::Member => "Workspace member",
            Self::Reviewer => "Workspace reviewer",
            Self::DirectMember => "Direct member",
            Self::DirectReviewer => "Direct reviewer",
            Self::Outsider => "Outside reader",
            Self::NoGitHub => "Member without GitHub",
        }
    }

    pub(super) fn credential(self) -> String {
        format!("{:064x}", self as u128 + 1)
    }

    pub(super) fn view(self) -> Value {
        json!({"id": self.id(), "name": self.name()})
    }
}

pub(crate) struct Fixture {
    pub(crate) router: Router,
    pub(crate) store: Arc<dyn Store>,
    pub(crate) model_gateway: Option<Arc<ModelGateway>>,
    _files: TempDir,
    schema: ScratchSchema,
}

pub(crate) const PROJECT: ProjectId = ProjectId(Uuid::from_u128(101));
pub(super) const OTHER: ProjectId = ProjectId(Uuid::from_u128(102));

impl Fixture {
    pub(super) fn new() -> Option<Self> {
        Self::with_colliding_names(false)
    }

    pub(super) fn with_colliding_names(collide: bool) -> Option<Self> {
        Self::build(Arc::new(test_runtime(collide)), Vec::new(), false)
    }

    pub(crate) fn with_agent_logins(
        secret_keys: Vec<SecretKey>,
        http_loopback: bool,
    ) -> Option<Self> {
        Self::build(
            Arc::new(test_runtime(false).no_verify_in_drop()),
            secret_keys,
            http_loopback,
        )
    }

    fn build(
        runtime: Arc<dyn Runtime>,
        secret_keys: Vec<SecretKey>,
        http_loopback: bool,
    ) -> Option<Self> {
        let schema = ScratchSchema::create("agent_session_api")?;
        let files = tempfile::tempdir().unwrap();
        let address = "127.0.0.1:0".parse().unwrap();
        let app = ConfiguredApplicationFactory {
            runtime,
            ..Default::default()
        }
        .compose(Settings {
            bind: address,
            database_url: schema.scoped_url().into(),
            trusted_proxies: Default::default(),
            app_origin: ORIGIN.into(),
            api_origin: "https://api.mokly.example".into(),
            desktop_client: false,
            mail: Mail::Log,
            preview_sign_in: None,
            github: None,
            billing: None,
            builds: None,
            secret_keys,
            mokly_claude_key: None,
            http_loopback,
            publications: PublicationSettings {
                upload_memory_bytes: 536_870_912,
                upload_blob_gzip: false,
                ingest_workers: 1,
                domain: "catalogues.example.net".into(),
                scheme: "https".into(),
                port: None,
                bind: address,
                signing_key: "a".repeat(64),
                storage: FileStorage::Local(files.path().to_owned()),
                hot_cache_bytes: 0,
            },
        })
        .unwrap();
        let store = PgStoreFactory {
            runtime: Arc::new(SystemRuntime),
        }
        .connect(schema.scoped_url())
        .unwrap();
        store.transaction(&mut Callback(&mut seed)).unwrap();
        let model_gateway = app.model_gateway.clone();
        Some(Self {
            router: app.build_router(Arc::new(Unimock::new(()))).unwrap(),
            store,
            model_gateway,
            _files: files,
            schema,
        })
    }

    pub(crate) fn connection(&self) -> PgConnection {
        PgConnection::establish(self.schema.scoped_url()).unwrap()
    }

    pub(crate) async fn response(&self, request: Request<Body>, status: u16) -> Value {
        let (actual, body) = self.exchange(request).await;
        assert_eq!(actual, status, "{body}");
        body
    }

    pub(super) async fn exchange(&self, request: Request<Body>) -> (u16, Value) {
        let response = checked(self.router.clone(), request).await;
        assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
        assert_eq!(response.headers()["x-request-id"], "session-test");
        let actual = response.status().as_u16();
        let bytes = to_bytes(response.into_body(), 1024 * 1024).await.unwrap();
        assert_eq!(bytes.is_empty(), actual == 204);
        let body = if actual == 204 {
            Value::Null
        } else {
            serde_json::from_slice(&bytes).unwrap()
        };
        (actual, body)
    }

    pub(super) async fn start(&self, reader: Reader) -> Value {
        self.create_branch(PROJECT, reader, "feat/review", "First message")
            .await["session"]
            .clone()
    }

    pub(super) async fn create_branch(
        &self,
        project: ProjectId,
        reader: Reader,
        start_branch: &str,
        message: &str,
    ) -> Value {
        self.response(
            post(
                reader,
                &branches(project),
                json!({"startBranch": start_branch, "message": message}),
            ),
            201,
        )
        .await
    }

    pub(super) async fn add_session(
        &self,
        reader: Reader,
        session: &Value,
        message: &str,
    ) -> Value {
        self.response(
            post(
                reader,
                &format!("{}/sessions", branch(PROJECT, &session["agentBranchId"])),
                json!({"message": message}),
            ),
            201,
        )
        .await
    }
}

pub(super) fn branches(project: ProjectId) -> String {
    format!("/v1/projects/{}/agent-branches", project.0)
}

pub(super) fn branch(project: ProjectId, id: &Value) -> String {
    format!("{}/{}", branches(project), id.as_str().unwrap())
}

pub(super) fn sessions(project: ProjectId) -> String {
    format!("/v1/projects/{}/agent-sessions", project.0)
}

pub(super) fn one(project: ProjectId, session: &Value) -> String {
    format!("{}/{}", sessions(project), session["id"].as_str().unwrap())
}

pub(crate) fn request(method: Method, reader: Option<Reader>, path: &str, csrf: bool) -> Builder {
    let mut builder = Request::builder()
        .method(method)
        .uri(path)
        .extension(ConnectInfo("127.0.0.1:7000".parse::<SocketAddr>().unwrap()))
        .header(header::ORIGIN, ORIGIN)
        .header("x-request-id", "session-test");
    if let Some(reader) = reader {
        builder = builder.header(
            header::COOKIE,
            format!("mkc_session={}", reader.credential()),
        );
    }
    if csrf {
        builder = builder.header("x-csrf-token", "session-csrf");
    }
    builder
}

pub(crate) fn get(reader: Option<Reader>, path: &str) -> Request<Body> {
    request(Method::GET, reader, path, false)
        .body(Body::empty())
        .unwrap()
}

pub(super) fn post(reader: Reader, path: &str, value: Value) -> Request<Body> {
    request(Method::POST, Some(reader), path, true)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(value.to_string()))
        .unwrap()
}

pub(super) fn action(reader: Reader, path: &str) -> Request<Body> {
    request(Method::POST, Some(reader), path, true)
        .body(Body::empty())
        .unwrap()
}
