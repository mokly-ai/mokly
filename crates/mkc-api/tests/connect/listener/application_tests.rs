//! Application startup, serving and shutdown of the internal connect route.

use std::future::pending;
use std::io::ErrorKind;
use std::net::SocketAddr;
use std::path::Path;

use axum::http::StatusCode;
use diesel::prelude::*;
use mkc_api::application::{ApplicationFactory, SystemApplicationFactory};
use mkc_api::connect::link::InternalScreenBindError;
use mkc_api::error::ApiError;
use mkc_config::connect::ConnectSettings;
use mkc_config::publications::{FileStorage, PublicationSettings};
use mkc_config::settings::{Mail, Settings};
use mkc_db::schema::connect::connect_replicas;
use mkc_test_pg::scratch_schema::ScratchSchema;
use tokio::net::TcpListener;
use tokio::task::yield_now;
use tokio::time;
use tokio_util::sync::CancellationToken;
use tokio_util::task::AbortOnDropHandle;
use uuid::Uuid;

use super::fixture::{GUARD, guarded};

#[tokio::test]
async fn api_serves_the_internal_route_at_its_heartbeat_address() {
    let schema = ScratchSchema::create("connect_application").unwrap();
    let files = tempfile::tempdir().unwrap();
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let app = SystemApplicationFactory
        .create(settings(
            &schema,
            listener.local_addr().unwrap(),
            files.path(),
        ))
        .unwrap();
    let mut database = PgConnection::establish(schema.scoped_url()).unwrap();
    let shutdown = CancellationToken::new();
    let signal = shutdown.clone().cancelled_owned();
    let serving = AbortOnDropHandle::new(tokio::spawn(async move {
        app.serve_on_until(listener, Box::pin(signal)).await
    }));

    let address = time::timeout(GUARD, async {
        loop {
            if let Some(address) = replica_address(&mut database) {
                break address;
            }
            yield_now().await;
        }
    })
    .await;
    assert!(
        address.is_ok(),
        "the first connect heartbeat must record the internal address: {address:?}"
    );
    let address = address.unwrap();

    let client = reqwest::Client::builder().no_proxy().build().unwrap();
    let link = Uuid::now_v7();
    let response = time::timeout(
        GUARD,
        client
            .get(format!("http://{address}/links/{link}/screen/"))
            .send(),
    )
    .await;
    assert!(
        matches!(response, Ok(Ok(_))),
        "the internal screen route at {address} must answer: {response:?}"
    );
    let response = response.unwrap().unwrap();
    assert_eq!(response.status(), StatusCode::MISDIRECTED_REQUEST);
    assert_eq!(response.headers()["mokly-screen-error"], "not-held");

    shutdown.cancel();
    let result = time::timeout(GUARD, serving).await;
    assert!(matches!(result, Ok(Ok(Ok(())))), "API shutdown: {result:?}");
}

#[tokio::test]
async fn api_serve_returns_the_typed_internal_bind_error() {
    let schema = ScratchSchema::create("connect_application").unwrap();
    let files = tempfile::tempdir().unwrap();
    let occupied = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let internal_address = occupied.local_addr().unwrap();
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let bind = listener.local_addr().unwrap();
    let mut settings = settings(&schema, bind, files.path());
    settings.connect.internal_address = internal_address;
    let app = SystemApplicationFactory.create(settings).unwrap();

    let result = guarded(app.serve_on_until(listener, Box::pin(pending()))).await;
    let bind_error = result.as_ref().err().and_then(|error| match error {
        ApiError::Internal(error) => error.source_ref().downcast_ref::<InternalScreenBindError>(),
        _ => None,
    });
    assert!(
        matches!(bind_error,
            Some(InternalScreenBindError::Bind { address, source })
                if *address == internal_address && source.kind() == ErrorKind::AddrInUse
        ),
        "{result:?}"
    );
}

fn replica_address(database: &mut PgConnection) -> Option<SocketAddr> {
    connect_replicas::table
        .select(connect_replicas::address)
        .first::<Option<String>>(database)
        .optional()
        .unwrap()
        .flatten()
        .map(|address| address.parse().unwrap())
}

fn settings(schema: &ScratchSchema, bind: SocketAddr, files: &Path) -> Settings {
    Settings {
        trusted_proxies: Default::default(),
        database_url: schema.scoped_url().to_owned(),
        bind,
        connect: ConnectSettings::default(),
        app_origin: "http://localhost:8081".into(),
        desktop_client: false,
        api_origin: format!("http://{bind}"),
        mail: Mail::Log,
        github: None,
        builds: None,
        billing: None,
        preview_sign_in: None,
        publications: PublicationSettings {
            upload_memory_bytes: 536_870_912,
            upload_blob_gzip: false,
            ingest_workers: 8,
            domain: "catalogues.example.net".into(),
            scheme: "https".into(),
            port: None,
            bind,
            signing_key: "a".repeat(64),
            storage: FileStorage::Local(files.to_owned()),
            hot_cache_bytes: 0,
        },
    }
}
