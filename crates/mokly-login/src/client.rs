//! Authorization, code exchange, refresh and revocation.

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use url::Url;

use crate::authorization::{Authorization, CLIENT_ID, code_redirect};
use crate::credentials::TokenResponse;
use crate::http::{Http, Metadata, ReqwestHttp, discover};
use crate::loopback::Loopback;
use crate::receiver::OAuthUrl;
use crate::{
    CredentialStore, CredentialUpdate, Error, Login, Operation, Receiver, Result, Secrets,
};

const LOCK_RETRY: Duration = Duration::from_millis(50);

/// Terminal and browser actions supplied by the command.
#[async_trait]
pub trait Interaction: Send + Sync {
    /// Start the browser opener and report whether it opened the address.
    async fn open_browser(&self, url: &Url) -> bool;

    /// Show the code flow address and read one code without echo.
    async fn paste_code(&self, url: &Url) -> Result<String>;
}

/// A command's stop request before the client sends a refresh.
pub trait RefreshCancellation: Send + Sync {
    /// Observe a stop request before starting the next operation.
    fn is_cancelled(&self) -> bool;

    /// Wait for a stop request while discovery or lock acquisition is pending.
    fn cancelled(&self) -> Pin<Box<dyn Future<Output = ()> + Send + '_>>;

    /// Keep the process alive from the refresh request to the saved credentials.
    /// Return `None` when the command must exit at once.
    fn protect(&self) -> Option<Box<dyn RefreshProtection>>;
}

/// A scope in which the command must not end, because the receiver can have rotated the login.
pub trait RefreshProtection: Send {}

/// Options for one interactive sign-in.
pub struct SignIn<'a> {
    /// Comma-separated scopes to add to the defaults.
    pub extra_scopes: Option<&'a str>,
    /// Name of the current computer, if the operating system supplied it.
    pub device_label: Option<&'a str>,
    /// Skip launching a browser and go straight to the pasted code.
    pub no_browser: bool,
}

/// Local logout status, including an optional failure to revoke remotely.
#[derive(Debug)]
pub enum Logout {
    /// The receiver had no local credential.
    AlreadySignedOut,
    /// Mokly removed the local login.
    SignedOut {
        /// The remote failure to warn about, when revocation failed.
        revoke_warning: Option<crate::Error>,
    },
}

/// OAuth client for any receiver that serves the discovery document.
pub struct Client {
    http: Box<dyn Http>,
    store: Arc<dyn CredentialStore>,
}

impl Client {
    /// Build the HTTP client and use the supplied credential store.
    pub fn new(store: Arc<dyn CredentialStore>) -> Result<Self> {
        Ok(Self {
            http: Box::new(ReqwestHttp::new()?),
            store,
        })
    }

    /// Approve in a browser, exchange the code, and save the login.
    pub async fn sign_in(
        &self,
        receiver: &Receiver,
        options: &SignIn<'_>,
        interaction: &dyn Interaction,
        secrets: &mut Secrets,
    ) -> Result<Login> {
        let metadata = discover(self.http.as_ref(), receiver).await?;
        let authorization = Authorization::new(options.extra_scopes)?;
        let (code, redirect) = authorize(&metadata, &authorization, options, interaction).await?;
        secrets.remember(&code);
        secrets.remember(authorization.verifier());
        let form = [
            ("grant_type", "authorization_code"),
            ("client_id", CLIENT_ID),
            ("code", code.as_str()),
            ("redirect_uri", redirect.as_str()),
            ("code_verifier", authorization.verifier()),
        ];
        let login = self
            .tokens(
                Operation::Exchange,
                &metadata.token,
                &form,
                authorization.scope(),
                secrets,
            )
            .await?;
        self.store
            .lock()
            .await?
            .save(receiver, login.clone(), secrets)?;
        Ok(login)
    }

    /// Allow cancellation before rotation. Finish and save any refresh already sent.
    pub async fn refresh(
        &self,
        receiver: &Receiver,
        secrets: &mut Secrets,
        cancellation: &dyn RefreshCancellation,
    ) -> Result<Option<Login>> {
        check_stop(cancellation)?;
        if self.store.read(receiver, secrets)?.is_none() {
            check_stop(cancellation)?;
            return Ok(None);
        }
        check_stop(cancellation)?;
        let metadata = tokio::select! {
            biased;
            () = cancellation.cancelled() => return Err(Error::Cancelled),
            metadata = discover(self.http.as_ref(), receiver) => metadata?,
        };
        let store = tokio::select! {
            biased;
            () = cancellation.cancelled() => return Err(Error::Cancelled),
            store = self.refresh_lock(cancellation) => store?,
        };
        check_stop(cancellation)?;
        let current = self.store.read(receiver, secrets)?;
        check_stop(cancellation)?;
        let Some(current) = current else {
            return Ok(None);
        };
        let form = [
            ("grant_type", "refresh_token"),
            ("client_id", CLIENT_ID),
            ("refresh_token", current.refresh_token()),
        ];
        let _protection = cancellation.protect().ok_or(Error::Cancelled)?;
        let login = self
            .tokens(
                Operation::Refresh,
                &metadata.token,
                &form,
                current.scope(),
                secrets,
            )
            .await?;
        store.save(receiver, login.clone(), secrets)?;
        Ok(Some(login))
    }

    async fn refresh_lock(
        &self,
        cancellation: &dyn RefreshCancellation,
    ) -> Result<Box<dyn CredentialUpdate + '_>> {
        loop {
            check_stop(cancellation)?;
            if let Some(store) = self.store.try_lock().await? {
                return Ok(store);
            }
            tokio::time::sleep(LOCK_RETRY).await;
        }
    }

    /// Try revocation and remove the login even when the receiver fails.
    pub async fn logout(&self, receiver: &Receiver, secrets: &mut Secrets) -> Result<Logout> {
        let store = self.store.lock().await?;
        let Some(login) = self.store.read(receiver, secrets)? else {
            return Ok(Logout::AlreadySignedOut);
        };
        let revoke_warning = self.revoke(receiver, &login).await.err();
        store.remove(receiver, secrets)?;
        Ok(Logout::SignedOut { revoke_warning })
    }

    async fn revoke(&self, receiver: &Receiver, login: &Login) -> Result<()> {
        let metadata = discover(self.http.as_ref(), receiver).await?;
        let form = [
            ("client_id", CLIENT_ID),
            ("token_type_hint", "refresh_token"),
            ("token", login.refresh_token()),
        ];
        self.http
            .send(Operation::Revoke, &metadata.revocation, Some(&form))
            .await?;
        Ok(())
    }

    async fn tokens(
        &self,
        operation: Operation,
        endpoint: &OAuthUrl,
        form: &[(&str, &str)],
        default_scope: &str,
        secrets: &mut Secrets,
    ) -> Result<Login> {
        let response: TokenResponse = self
            .http
            .send(operation, endpoint, Some(form))
            .await?
            .json(operation)?;
        response
            .into_login(default_scope, secrets)
            .ok_or(Error::Response(operation))
    }
}

fn check_stop(cancellation: &dyn RefreshCancellation) -> Result<()> {
    if cancellation.is_cancelled() {
        return Err(Error::Cancelled);
    }
    Ok(())
}

async fn authorize(
    metadata: &Metadata,
    authorization: &Authorization,
    options: &SignIn<'_>,
    interaction: &dyn Interaction,
) -> Result<(String, Url)> {
    if !options.no_browser
        && let Ok(listener) = Loopback::bind().await
    {
        let url =
            authorization.request(&metadata.authorization, &listener.url, options.device_label);
        if let Some(returned) =
            browser_return(&listener, authorization.state(), &url, interaction).await
        {
            return Ok((returned?, listener.url));
        }
    }
    let redirect = code_redirect(&metadata.authorization);
    let manual_url =
        authorization.request(&metadata.authorization, &redirect, options.device_label);
    Ok((interaction.paste_code(&manual_url).await?, redirect))
}

async fn browser_return(
    listener: &Loopback,
    state: &str,
    url: &Url,
    interaction: &dyn Interaction,
) -> Option<Result<String>> {
    let callback = listener.receive(state);
    tokio::pin!(callback);
    tokio::select! {
        returned = &mut callback => Some(returned),
        opened = interaction.open_browser(url) => {
            if opened { Some(callback.await) } else { None }
        }
    }
}
