//! Authorization, code exchange, refresh and revocation.

use std::sync::Arc;

use async_trait::async_trait;
use url::Url;

use crate::authorization::{Authorization, CLIENT_ID, code_redirect};
use crate::credentials::TokenResponse;
use crate::http::{Http, Metadata, ReqwestHttp, discover};
use crate::loopback::Loopback;
use crate::{CredentialStore, Login, Operation, Receiver, Result, Secrets};

/// Terminal and browser actions supplied by the command.
#[async_trait]
pub trait Interaction: Send + Sync {
    /// Whether pasted input can be offered while the browser is open.
    fn is_terminal(&self) -> bool;

    /// Start the browser opener and report whether it opened the address.
    async fn open_browser(&self, url: &Url) -> bool;

    /// Show the code flow address and read one code without echo.
    async fn paste_code(&self, url: &Url, fallback: bool) -> Result<String>;
}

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
            .tokens(Operation::Exchange, &metadata.token, &form, secrets)
            .await?;
        self.store
            .lock()
            .await?
            .save(receiver, login.clone(), secrets)?;
        Ok(login)
    }

    /// Rotate a stored token pair and save it before returning the access token.
    pub async fn refresh(
        &self,
        receiver: &Receiver,
        secrets: &mut Secrets,
    ) -> Result<Option<Login>> {
        let store = self.store.lock().await?;
        let Some(current) = self.store.read(receiver, secrets)? else {
            return Ok(None);
        };
        let metadata = discover(self.http.as_ref(), receiver).await?;
        let form = [
            ("grant_type", "refresh_token"),
            ("client_id", CLIENT_ID),
            ("refresh_token", current.refresh_token()),
        ];
        let login = self
            .tokens(Operation::Refresh, &metadata.token, &form, secrets)
            .await?;
        store.save(receiver, login.clone(), secrets)?;
        Ok(Some(login))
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
        endpoint: &Url,
        form: &[(&str, &str)],
        secrets: &mut Secrets,
    ) -> Result<Login> {
        let response: TokenResponse = self
            .http
            .send(operation, endpoint, Some(form))
            .await?
            .json(operation)?;
        response
            .into_login(secrets)
            .ok_or(crate::Error::Response(operation))
    }
}

async fn authorize(
    metadata: &Metadata,
    authorization: &Authorization,
    options: &SignIn<'_>,
    interaction: &dyn Interaction,
) -> Result<(String, Url)> {
    let redirect = code_redirect(&metadata.authorization);
    let manual_url =
        authorization.request(&metadata.authorization, &redirect, options.device_label);
    let listener = if options.no_browser {
        None
    } else {
        Loopback::bind().await.ok()
    };
    let Some(listener) = listener else {
        return Ok((interaction.paste_code(&manual_url, false).await?, redirect));
    };
    let url = authorization.request(&metadata.authorization, &listener.url, options.device_label);
    let browser = browser_return(&listener, authorization.state(), &url, interaction);
    if interaction.is_terminal() {
        let pasted = interaction.paste_code(&manual_url, true);
        tokio::pin!(pasted);
        tokio::select! {
            returned = browser => match returned {
                Some(returned) => Ok((returned?, listener.url)),
                None => Ok((pasted.await?, redirect)),
            },
            code = &mut pasted => Ok((code?, redirect)),
        }
    } else {
        match browser.await {
            Some(returned) => Ok((returned?, listener.url)),
            None => Ok((interaction.paste_code(&manual_url, false).await?, redirect)),
        }
    }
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
