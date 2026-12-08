//! Trait-backed code issuance and exchange entry points.

use std::sync::Arc;

use chrono::{DateTime, Duration, Utc};
use mkc_auth::runtime::{Runtime, hash};
use mkc_domain::ids::ProjectId;
use mkc_store_interface::connect_code::ConnectCode;
use mkc_store_interface::store::{Store, run_transaction};
use uuid::Uuid;

use super::credentials;
use super::error::{Error, ErrorResultExt, Result};
use super::exchange::Exchange;
use super::input::Body;
use super::views::LinkGrant;

/// Identity of the branch sandbox that receives a code.
pub struct SandboxStart {
    /// Opaque ID of the sandbox record.
    pub sandbox_id: Uuid,
    /// Project that owns the sandbox.
    pub project_id: ProjectId,
    /// Branch that the sandbox serves.
    pub branch: String,
}

/// A newly issued code. The caller receives its plaintext only at creation.
pub struct IssuedCode {
    /// Code to pass to the sandbox.
    pub code: String,
    /// Exclusive expiry time.
    pub expires_at: DateTime<Utc>,
}

/// Code operations for sandbox startup and machine exchange.
#[unimock::unimock(api = ConnectApiMock)]
pub trait ConnectApi: Send + Sync {
    /// Issue a code for a sandbox start. Production code does not call this yet.
    ///
    /// The exchange reads the sandbox end time only from its current link.
    /// A code for a sandbox that ends before its first exchange works until it expires.
    fn create_code(&self, start: &SandboxStart) -> Result<IssuedCode>;
    /// Admit and exchange a valid machine request from the selected peer IP.
    fn exchange(&self, body: &[u8], peer: &str) -> Result<LinkGrant>;
}

/// Store-backed connect policy with application and API origins from settings.
pub struct ConnectService {
    /// Transactional store for codes, links, projects and admission windows.
    pub store: Arc<dyn Store>,
    /// Clock, credential seed and link ID generator.
    pub runtime: Arc<dyn Runtime>,
    /// Origin of the application that frames the machine's screens.
    pub app_origin: String,
    /// Public API origin that serves the WebSocket.
    pub api_origin: String,
}

impl ConnectApi for ConnectService {
    fn create_code(&self, start: &SandboxStart) -> Result<IssuedCode> {
        let now = self.runtime.now();
        let secret = self
            .runtime
            .secret()
            .context("generate connect code secret")?;
        let code = credentials::code(&secret)?;
        let record = ConnectCode {
            code_hash: hash(&code),
            sandbox_id: start.sandbox_id,
            project_id: start.project_id,
            branch: start.branch.clone(),
            created_at: now,
            expires_at: now + Duration::minutes(10),
            used_at: None,
        };
        run_transaction(
            self.store.as_ref(),
            "run connect transaction",
            &mut |queries| {
                queries
                    .insert_connect_code(&record)
                    .context("store connect code")
            },
        )?;
        Ok(IssuedCode {
            code,
            expires_at: record.expires_at,
        })
    }

    fn exchange(&self, body: &[u8], peer: &str) -> Result<LinkGrant> {
        let body = Body::read(body)?;
        let now = self.runtime.now();
        self.admit(peer, now)?;
        let Body::Current(request) = body else {
            return Err(Error::UnsupportedLinkVersion);
        };

        let secret = self
            .runtime
            .secret()
            .context("generate link token secret")?;
        let link_token = credentials::token(&secret)?;
        let exchange = Exchange {
            code_hash: hash(request.code.expose()),
            token_hash: hash(&link_token),
            request: *request,
            link_token,
            link_id: self.runtime.id(),
        };
        run_transaction(
            self.store.as_ref(),
            "run connect transaction",
            &mut |queries| exchange.run(self, queries),
        )
    }
}
