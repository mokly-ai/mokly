//! Registered clients and the fixture shared with the approval page.

use std::sync::LazyLock;

use serde::Serialize;

use crate::scopes::Scope;

static CLIENTS: LazyLock<[KnownClient; 2]> = LazyLock::new(|| {
    [
        KnownClient {
            id: "mokly-cli",
            name: "Mokly CLI",
            redirects: &[
                Redirect::Loopback {
                    prefix: "http://127.0.0.1:",
                    path: "/callback",
                },
                Redirect::App {
                    path: "/oauth/code",
                },
            ],
            scopes: Scope::ALL
                .iter()
                .copied()
                .filter(|scope| *scope != Scope::KeysWrite)
                .collect(),
        },
        KnownClient {
            id: "mokly-desktop",
            name: "Mokly app",
            redirects: &[Redirect::Exact {
                uri: "mokly://auth/desktop/callback",
            }],
            scopes: Scope::ALL.to_vec(),
        },
    ]
});

/// An approved client and the requests it may make.
#[derive(Serialize)]
pub struct KnownClient {
    id: &'static str,
    name: &'static str,
    redirects: &'static [Redirect],
    scopes: Vec<Scope>,
}

#[derive(Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
enum Redirect {
    Loopback {
        prefix: &'static str,
        path: &'static str,
    },
    App {
        path: &'static str,
    },
    Exact {
        uri: &'static str,
    },
}

impl KnownClient {
    pub(crate) fn redirect(&self, supplied: Option<&str>, app_origin: &str) -> Option<String> {
        match supplied {
            Some(uri) => self
                .redirects
                .iter()
                .any(|redirect| redirect.matches(uri, app_origin))
                .then(|| uri.to_owned()),
            None => match self.redirects {
                [Redirect::Exact { uri }] => Some((*uri).to_owned()),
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
                .strip_prefix(*prefix)
                .and_then(|rest| rest.strip_suffix(*path))
                .is_some_and(|port| {
                    port.bytes().all(|byte| byte.is_ascii_digit()) && port.parse::<u16>().is_ok()
                }),
            Self::App { path } => uri.strip_prefix(app_origin) == Some(*path),
            Self::Exact { uri: exact } => uri == *exact,
        }
    }
}

pub(crate) fn known_client(id: &str) -> Option<&'static KnownClient> {
    known_clients().iter().find(|client| client.id == id)
}

/// Return the registered clients for the approval page fixture.
pub fn known_clients() -> &'static [KnownClient] {
    CLIENTS.as_slice()
}

#[cfg(test)]
#[path = "_tests_/oauth_client_tests.rs"]
mod tests;
