//! API startup returns the typed error of an occupied internal port.

use std::future::pending;
use std::io::ErrorKind;

use mkc_api::application::{ApplicationFactory, SystemApplicationFactory};
use mkc_api::connect::link::InternalScreenBindError;
use mkc_api::error::ApiError;
use mkc_config::connect::ConnectSettings;
use mkc_config::publications::{FileStorage, PublicationSettings};
use mkc_config::settings::{Mail, Settings};
use mkc_test_pg::scratch_schema::ScratchSchema;
use tokio::net::TcpListener;

use super::fixture::guarded;

#[tokio::test]
async fn api_serve_returns_the_typed_internal_bind_error() {
    let schema = ScratchSchema::create("connect_application").unwrap();
    let files = tempfile::tempdir().unwrap();
    let occupied = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let internal_address = occupied.local_addr().unwrap();
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let bind = listener.local_addr().unwrap();
    let app = SystemApplicationFactory
        .create(Settings {
            trusted_proxies: Default::default(),
            database_url: schema.scoped_url().to_owned(),
            bind,
            connect: ConnectSettings {
                internal_address,
                ..Default::default()
            },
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
                storage: FileStorage::Local(files.path().to_owned()),
                hot_cache_bytes: 0,
            },
        })
        .unwrap();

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
