//! OAuth authorization URLs and their per-attempt PKCE proof.

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use rand::TryRng;
use rand::rngs::SysRng;
use sha2::{Digest, Sha256};
use url::Url;

use crate::receiver::OAuthUrl;
use crate::{Error, Result};

pub(crate) const CLIENT_ID: &str = "mokly-cli";
const DEFAULT_SCOPES: &[&str] = &["projects:read", "publications:read", "publish"];

pub(crate) struct Authorization {
    verifier: String,
    state: String,
    scope: String,
}

impl Authorization {
    pub(crate) fn new(extra_scope: Option<&str>) -> Result<Self> {
        let mut scopes = DEFAULT_SCOPES.to_vec();
        for scope in extra_scope.into_iter().flat_map(|value| value.split(',')) {
            let scope = scope.trim();
            if !scope.is_empty() && !scopes.contains(&scope) {
                scopes.push(scope);
            }
        }
        Ok(Self {
            verifier: random_proof()?,
            state: random_proof()?,
            scope: scopes.join(" "),
        })
    }

    pub(crate) fn request(
        &self,
        endpoint: &OAuthUrl,
        redirect: &Url,
        device_label: Option<&str>,
    ) -> Url {
        let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(self.verifier.as_bytes()));
        let mut url = endpoint.as_url().clone();
        {
            let mut query = url.query_pairs_mut();
            query.extend_pairs([
                ("response_type", "code"),
                ("client_id", CLIENT_ID),
                ("redirect_uri", redirect.as_str()),
                ("scope", self.scope.as_str()),
                ("state", self.state.as_str()),
                ("code_challenge", challenge.as_str()),
                ("code_challenge_method", "S256"),
            ]);
            if let Some(label) = device_label {
                query.append_pair("device_label", label);
            }
        }
        url
    }

    pub(crate) fn state(&self) -> &str {
        &self.state
    }

    pub(crate) fn verifier(&self) -> &str {
        &self.verifier
    }

    pub(crate) fn scope(&self) -> &str {
        &self.scope
    }
}

pub(crate) fn code_redirect(endpoint: &OAuthUrl) -> Url {
    let mut redirect = endpoint.as_url().clone();
    redirect.set_path("/oauth/code");
    redirect.set_query(None);
    redirect
}

fn random_proof() -> Result<String> {
    let mut bytes = [0u8; 32];
    if SysRng.try_fill_bytes(&mut bytes).is_err() {
        return Err(Error::Random);
    }
    Ok(URL_SAFE_NO_PAD.encode(bytes))
}
