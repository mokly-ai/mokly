//! Registered clients and the fixture shared with the approval page.

use std::sync::OnceLock;

use serde::{Deserialize, Serialize};

use crate::error::{Error, Result};
use crate::scopes::Scope;

const FIXTURE: &str = include_str!("oauth_clients.json");

/// An approved client and the requests it may make.
#[derive(Serialize, Deserialize)]
pub(crate) struct KnownClient {
    id: String,
    name: String,
    redirects: Vec<Redirect>,
    scopes: Vec<Scope>,
}

#[derive(Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
enum Redirect {
    Loopback { prefix: String, path: String },
    App { path: String },
    Exact { uri: String },
}

impl KnownClient {
    pub(crate) fn redirect(&self, supplied: Option<&str>, app_origin: &str) -> Option<String> {
        match supplied {
            Some(uri) => self
                .redirects
                .iter()
                .any(|redirect| redirect.matches(uri, app_origin))
                .then(|| uri.to_owned()),
            None => match self.redirects.as_slice() {
                [Redirect::Exact { uri }] => Some(uri.clone()),
                _ => None,
            },
        }
    }

    pub(crate) fn permits(&self, scope: Scope) -> bool {
        self.scopes.contains(&scope)
    }
}

impl Redirect {
    fn matches(&self, uri: &str, app_origin: &str) -> bool {
        match self {
            Self::Loopback { prefix, path } => uri
                .strip_prefix(prefix)
                .and_then(|rest| rest.strip_suffix(path))
                .is_some_and(|port| {
                    port.bytes().all(|byte| byte.is_ascii_digit()) && port.parse::<u16>().is_ok()
                }),
            Self::App { path } => uri.strip_prefix(app_origin) == Some(path),
            Self::Exact { uri: exact } => uri == exact,
        }
    }
}

pub(crate) fn known_client(id: &str) -> Result<Option<&'static KnownClient>> {
    static CLIENTS: OnceLock<serde_json::Result<Vec<KnownClient>>> = OnceLock::new();
    match CLIENTS.get_or_init(|| serde_json::from_str(FIXTURE)) {
        Ok(clients) => Ok(clients.iter().find(|client| client.id == id)),
        Err(error) => Err(Error::internal_message(format!(
            "read known OAuth clients: {error}"
        ))),
    }
}

/// Serialize the authoritative client registrations for the API and app.
pub fn generate_fixture() -> serde_json::Result<String> {
    serde_json::to_string_pretty(&[
        KnownClient {
            id: "mokly-cli".into(),
            name: "Mokly CLI".into(),
            redirects: vec![
                Redirect::Loopback {
                    prefix: "http://127.0.0.1:".into(),
                    path: "/callback".into(),
                },
                Redirect::App {
                    path: "/oauth/code".into(),
                },
            ],
            scopes: Scope::ALL
                .iter()
                .copied()
                .filter(|scope| *scope != Scope::KeysWrite)
                .collect(),
        },
        KnownClient {
            id: "mokly-desktop".into(),
            name: "Mokly app".into(),
            redirects: vec![Redirect::Exact {
                uri: "mokly://auth/desktop/callback".into(),
            }],
            scopes: Scope::ALL.to_vec(),
        },
    ])
}
