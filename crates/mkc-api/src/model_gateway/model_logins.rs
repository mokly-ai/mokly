//! The sealed agent logins of the login routes as the gateway's model logins.

use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_logins::{AgentLoginKind, AgentLoginRefusal, StoredAgentLogin};
use mkc_store_pg::store_error::log_and_convert;
use runner_protocol::sensitive::SensitiveString;
use runner_protocol::turns::Agent;
use runner_sidecar::logins::{LoginRefusal, LoginStoreError, ModelCredential, ModelLogin};
use serde::de::DeserializeOwned;
use url::Url;
use uuid::Uuid;

use crate::agent_logins::credential::{
    ApiKeyCredential, EndpointCredential, SubscriptionCredential,
};
use crate::agent_logins::service::associated_data;
use crate::secret_sealing::KeyRing;

use super::blocking;
use super::login_store::PostgresLoginStore;

const READ_LOGIN: &str = "read model login";
const MARK_REFUSED: &str = "mark refused login";

impl PostgresLoginStore {
    /// Read and open the agent login `id`; an ID that is not a UUID names none.
    pub(super) async fn read_model_login(
        &self,
        id: &str,
    ) -> Result<Option<ModelLogin>, LoginStoreError> {
        let Ok(id) = id.parse::<Uuid>() else {
            return Ok(None);
        };
        let read = blocking::read(self.store.clone(), READ_LOGIN, move |queries| {
            queries.agent_login_by_id(id)
        })
        .await;
        let Some(stored) = log_and_convert(READ_LOGIN, read, LoginStoreError::Unavailable)? else {
            return Ok(None);
        };
        let Some(login) = open(&self.keys, &stored) else {
            tracing::error!(
                operation = READ_LOGIN,
                "stored model login could not be opened"
            );
            return Err(LoginStoreError::Unavailable);
        };
        Ok(Some(login))
    }

    /// Mark the agent login `id` with `refusal` once; an unknown ID marks nothing.
    pub(super) async fn mark_model_refused(
        &self,
        id: &str,
        refusal: LoginRefusal,
    ) -> Result<(), LoginStoreError> {
        let Ok(id) = id.parse::<Uuid>() else {
            return Ok(());
        };
        let refusal = stored_refusal(refusal);
        let at = self.runtime.now();
        let marked = blocking::transaction(self.store.clone(), MARK_REFUSED, move |queries| {
            queries.mark_agent_login_refused(id, refusal, at)
        })
        .await;
        log_and_convert(MARK_REFUSED, marked, LoginStoreError::Unavailable)
    }
}

/// The mark of each refusal that lasts until the owner acts.
pub(super) fn stored_refusal(refusal: LoginRefusal) -> AgentLoginRefusal {
    match refusal {
        LoginRefusal::Unauthorized | LoginRefusal::UnauthorizedAfterRefresh => {
            AgentLoginRefusal::Unauthorized
        }
        LoginRefusal::RefreshRefused => AgentLoginRefusal::RefreshRejected,
    }
}

/// Open a stored login as the login that it was stored as.
///
/// A failed open or a document that does not parse gives `None`. Neither
/// error is kept, because either can quote the secret.
fn open(keys: &KeyRing, stored: &StoredAgentLogin) -> Option<ModelLogin> {
    let data = associated_data(stored.id, stored.owner, stored.agent, stored.kind);
    let opened = keys
        .open(&stored.secret_key_id, data.as_bytes(), &stored.secret)
        .ok()?;
    let bytes = opened.expose();
    let (credential, upstream) = match stored.kind {
        AgentLoginKind::ApiKey => {
            let document: ApiKeyCredential = parse(bytes)?;
            (
                ModelCredential::ApiKey(SensitiveString::new(document.api_key)),
                None,
            )
        }
        AgentLoginKind::Endpoint => {
            let document: EndpointCredential = parse(bytes)?;
            let upstream = Url::parse(&document.url).ok()?;
            (
                ModelCredential::ApiKey(SensitiveString::new(document.api_key)),
                Some(upstream),
            )
        }
        AgentLoginKind::Subscription => {
            let document: SubscriptionCredential = parse(bytes)?;
            (
                ModelCredential::FixedToken(SensitiveString::new(document.token)),
                None,
            )
        }
    };
    let agent = match stored.agent {
        SessionAgent::Claude => Agent::Claude,
    };
    Some(ModelLogin {
        agent,
        upstream,
        credential,
    })
}

fn parse<T: DeserializeOwned>(bytes: &[u8]) -> Option<T> {
    serde_json::from_slice(bytes).ok()
}
