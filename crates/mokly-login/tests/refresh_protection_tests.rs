//! A forced exit waits for a sent refresh until the store holds its tokens.

#[expect(
    dead_code,
    reason = "the refresh tests use only the OAuth routes of the server"
)]
mod support;

use std::fs;
use std::future::{Future, pending};
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use mokly_login::{
    Client, CredentialStore, Error, Receiver, RefreshCancellation, RefreshProtection, Secrets,
    Store,
};
use serde_json::json;
use tempfile::TempDir;

use support::{Responses, Server};

#[tokio::test]
async fn a_refresh_is_protected_until_the_store_holds_its_tokens() {
    let mut fixture = Fixture::start().await;
    let at_release = Arc::new(Mutex::new(None));
    let protection = SavedAtRelease {
        store: fixture.store.clone(),
        receiver: Receiver::resolve(Some(fixture.server.receiver.origin()), None).unwrap(),
        token: at_release.clone(),
    };
    fixture
        .refresh(Stop(Mutex::new(Some(Box::new(protection)))))
        .await
        .unwrap();
    assert_eq!(
        fixture.server.next_form().await["refresh_token"],
        "refresh-old"
    );
    assert_eq!(at_release.lock().unwrap().as_deref(), Some("access-next"));
}

#[tokio::test]
async fn a_forced_exit_before_the_request_keeps_the_saved_login() {
    let mut fixture = Fixture::start().await;
    let refreshed = fixture.refresh(Stop(Mutex::new(None))).await;
    assert!(matches!(refreshed, Err(Error::Cancelled)), "{refreshed:?}");
    assert!(fixture.server.no_form_arrived());
}

struct Fixture {
    server: Server,
    store: Arc<Store>,
    _directory: TempDir,
}

impl Fixture {
    async fn start() -> Self {
        let server = Server::start(Responses::default()).await;
        let directory = tempfile::tempdir().unwrap();
        let login = json!({
            server.receiver.origin(): {
                "access_token": "access-old",
                "refresh_token": "refresh-old",
                "scope": "publish",
            },
        });
        fs::write(directory.path().join("credentials.json"), login.to_string()).unwrap();
        Self {
            server,
            store: Arc::new(Store::in_directory(directory.path().into())),
            _directory: directory,
        }
    }

    async fn refresh(&self, stop: Stop) -> mokly_login::Result<()> {
        Client::new(self.store.clone())?
            .refresh(&self.server.receiver, &mut Secrets::default(), &stop)
            .await
            .map(|_| ())
    }
}

/// Requests no stop, and gives its protection once. Without one, a forced exit is due.
struct Stop(Mutex<Option<Box<dyn RefreshProtection>>>);

impl RefreshCancellation for Stop {
    fn is_cancelled(&self) -> bool {
        false
    }

    fn cancelled(&self) -> Pin<Box<dyn Future<Output = ()> + Send + '_>> {
        Box::pin(pending())
    }

    fn protect(&self) -> Option<Box<dyn RefreshProtection>> {
        self.0.lock().unwrap().take()
    }
}

struct SavedAtRelease {
    store: Arc<Store>,
    receiver: Receiver,
    token: Arc<Mutex<Option<String>>>,
}

impl RefreshProtection for SavedAtRelease {}

impl Drop for SavedAtRelease {
    fn drop(&mut self) {
        let login = self.store.read(&self.receiver, &mut Secrets::default());
        *self.token.lock().unwrap() = login.unwrap().map(|login| login.access_token().to_owned());
    }
}
