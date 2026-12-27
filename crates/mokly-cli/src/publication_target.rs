//! Credential and project resolution for the native publish command.

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex, OnceLock};

use async_trait::async_trait;
use mokly_catalogue::config::ConfigLoader;
use mokly_cli::build::BuildError;
use mokly_cli::cancellation::{self, OutputProtection};
use mokly_cli::output::Mode;
use mokly_cli::publication::command::{Options, ResolveSettings};
use mokly_cli::publication::error::{Error, Result};
use mokly_cli::publication::mapping::{build_result, checkout_result};
use mokly_cli::redaction::{Redactor, SafeText};
use mokly_login::{
    Client, CredentialStore, Operation, Receiver, RefreshCancellation, RefreshProtection, Secrets,
    Store,
};
use mokly_model::fixed;
use mokly_model::output::upload::Publication;
use mokly_model::output::upload_fields::ConfigPath;
use mokly_publish::checkout::Inspection;
use mokly_publish::error;
use mokly_publish::exchange::RefreshToken;
use mokly_publish::http::Http;
use mokly_publish::redaction::Secret;
use mokly_publish::runtime::Cancellation;
use mokly_publish::settings::{Settings, Token};
use mokly_publish::targets;

use crate::terminal::Terminal;

pub(super) enum Credential {
    Provided(Secret),
    Stored(Arc<StoredLogin>),
}

impl Credential {
    pub(super) fn resolve(
        token: Option<&Secret>,
        endpoint: &str,
        ci: bool,
        redactor: Arc<Redactor>,
        signals: Arc<dyn cancellation::Cancellation>,
    ) -> Result<Self> {
        if let Some(token) = token {
            return Ok(Self::Provided(token.clone()));
        }
        if ci {
            return Err(Error::MissingCredential);
        }
        let Ok(receiver) = Receiver::resolve(Some(endpoint), None) else {
            return Err(Error::MissingCredential);
        };
        let store = Arc::new(login_result(Store::system())?);
        let mut secrets = Secrets::default();
        let saved = store.read(&receiver, &mut secrets);
        redactor.register_secrets(secrets.values());
        if login_result(saved)?.is_none() {
            return Err(Error::MissingCredential);
        }
        Ok(Self::Stored(Arc::new(StoredLogin {
            receiver,
            store,
            redactor,
            signals,
            unreported: Mutex::new(None),
        })))
    }

    pub(super) fn stored(&self) -> Option<&Arc<StoredLogin>> {
        match self {
            Self::Provided(_) => None,
            Self::Stored(login) => Some(login),
        }
    }
}

pub(super) struct StoredLogin {
    pub(super) receiver: Receiver,
    store: Arc<dyn CredentialStore>,
    redactor: Arc<Redactor>,
    signals: Arc<dyn cancellation::Cancellation>,
    /// Holds back a forced exit from a sent refresh until `release`.
    unreported: Mutex<Option<Arc<dyn OutputProtection>>>,
}

impl StoredLogin {
    async fn secret(&self, cancellation: &dyn Cancellation) -> Result<Secret> {
        checkout_result(Ok(()), cancellation)?;
        let client = login_result(Client::new(self.store.clone()))?;
        let mut secrets = Secrets::default();
        let stop = RefreshStop {
            command: cancellation,
            signals: self.signals.as_ref(),
            sent: OnceLock::new(),
        };
        let refreshed = client.refresh(&self.receiver, &mut secrets, &stop).await;
        *self
            .unreported
            .lock()
            .unwrap_or_else(|error| error.into_inner()) = stop.sent.into_inner();
        self.redactor.register_secrets(secrets.values());
        let login = match refreshed {
            Err(mokly_login::Error::Cancelled) => return Err(error::Error::Cancelled.into()),
            outcome => login_result(outcome)?,
        };
        let login = login.ok_or(Error::MissingCredential)?;
        Ok(Secret::new(login.access_token()))
    }
}

impl StoredLogin {
    /// Let a forced exit end the command. Call this when the refreshed token is good,
    /// or when the command has reported why the refresh failed.
    pub(super) fn release(&self) {
        self.unreported
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .take();
    }
}

#[async_trait]
impl RefreshToken<Error> for StoredLogin {
    async fn refresh(&self, cancellation: &dyn Cancellation) -> Result<Token> {
        match Token::new(self.secret(cancellation).await?) {
            Ok(token) => {
                self.release();
                checkout_result(Ok(token), cancellation)
            }
            Err(_) => Err(invalid_refresh()),
        }
    }
}

struct RefreshStop<'a> {
    command: &'a dyn Cancellation,
    signals: &'a dyn cancellation::Cancellation,
    /// The protection of the refresh that this call sent.
    sent: OnceLock<Arc<dyn OutputProtection>>,
}

impl RefreshCancellation for RefreshStop<'_> {
    fn is_cancelled(&self) -> bool {
        self.command.is_cancelled()
    }

    fn cancelled(&self) -> Pin<Box<dyn Future<Output = ()> + Send + '_>> {
        self.command.cancelled()
    }

    fn protect(&self) -> Option<Box<dyn RefreshProtection>> {
        let protection: Arc<dyn OutputProtection> = self.signals.protect_output()?.into();
        let protection = self.sent.get_or_init(|| protection).clone();
        Some(Box::new(ProtectedRefresh {
            _output: protection,
        }))
    }
}

struct ProtectedRefresh {
    _output: Arc<dyn OutputProtection>,
}
impl RefreshProtection for ProtectedRefresh {}

pub(super) struct Target<'a> {
    pub(super) endpoint: &'a str,
    pub(super) credential: Credential,
    pub(super) project: Option<&'a str>,
    pub(super) concurrency: u8,
    pub(super) http: Arc<dyn Http>,
    pub(super) config: Arc<dyn ConfigLoader>,
    pub(super) mode: Mode,
    pub(super) terminal: &'a dyn Terminal,
}

#[async_trait]
impl ResolveSettings for Target<'_> {
    async fn resolve(
        &self,
        options: &Options,
        inspection: &Inspection,
        publication: &Publication,
        cancellation: &dyn Cancellation,
    ) -> Result<Settings> {
        let token = match &self.credential {
            Credential::Provided(token) => token.clone(),
            Credential::Stored(login) => login.secret(cancellation).await?,
        };
        let settings = match Settings::new(self.endpoint, token, self.concurrency) {
            Err(error::Error::Token) if self.credential.stored().is_some() => {
                return Err(invalid_refresh());
            }
            settings => settings?,
        };
        if let Some(login) = self.credential.stored() {
            login.release();
        }
        checkout_result(Ok(()), cancellation)?;
        if settings.endpoint().path() != "/" || settings.endpoint().query().is_some() {
            if self.project.is_some() {
                let mut warning = SafeText::from(self.mode.warning_prefix());
                warning.push_fixed(fixed!("Mokly ignores --project with an exact Plan URL.\n"));
                self.terminal.stderr(&warning);
            }
            return Ok(settings);
        }
        let config = match self.config.load(
            &options.directory,
            options.config.as_ref().and_then(|path| path.to_str()),
        ) {
            Ok(config) => config,
            Err(source) => return build_result(Err(BuildError::Catalogue { source })),
        };
        let config_path = match ConfigPath::new(&config.file, &inspection.root) {
            Ok(path) => path,
            Err(source) => {
                return build_result(Err(BuildError::Static {
                    source: mokly_static::error::Error::UploadField { source },
                }));
            }
        };
        tokio::select! {
            biased;
            () = cancellation.cancelled() => Err(Error::Exchange { source: error::Error::Cancelled }),
            result = targets::lookup(self.http.as_ref(), settings, &publication.repository, &config_path, self.project) => {
                match result {
                    Ok(settings) => Ok(settings),
                    Err(source) => Err(Error::Target { source }),
                }
            }
        }
    }
}

fn invalid_refresh() -> Error {
    Error::Login {
        source: mokly_login::Error::Response(Operation::Refresh),
    }
}

fn login_result<T>(result: mokly_login::Result<T>) -> Result<T> {
    match result {
        Ok(value) => Ok(value),
        Err(source) => Err(Error::Login { source }),
    }
}
