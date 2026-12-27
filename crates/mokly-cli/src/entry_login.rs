//! Composition of local credentials, OAuth, and terminal output.

use std::env;
use std::process::ExitCode;
use std::sync::Arc;

use mokly_cli::codes::Code;
use mokly_cli::grammar::{Login, Verb};
use mokly_cli::login_output;
use mokly_cli::output::Style;
use mokly_cli::redaction::{Message, Redactor, SafeText};
use mokly_login::{Client, CredentialStore, Receiver, Result, Secrets, SignIn, Store};
use mokly_model::fixed;
use tokio::sync::watch;

use crate::login_interaction::{LoginInteraction, SystemBrowser, host_name};
use crate::terminal::Terminal;

enum Action<'a> {
    Login(&'a Login),
    Logout,
}

enum Outcome {
    Status(Option<mokly_login::Login>),
    SignedIn(mokly_login::Login),
    Logout(mokly_login::Logout),
}

pub(super) fn run(
    command: Option<&Verb>,
    style: &Style,
    redactor: &Redactor,
    terminal: &Arc<dyn Terminal>,
) -> Option<ExitCode> {
    let (action, endpoint) = match command {
        Some(Verb::Login(options)) => (Action::Login(options), options.endpoint.as_deref()),
        Some(Verb::Logout(options)) => (Action::Logout, options.endpoint.as_deref()),
        _ => return None,
    };
    let environment = env::var("MOKLY_ENDPOINT").ok();
    let receiver = match Receiver::resolve(endpoint, environment.as_deref()) {
        Ok(receiver) => receiver,
        Err(error) => return Some(fail(&error, style, redactor, terminal.as_ref())),
    };
    let store = match Store::system() {
        Ok(store) => Arc::new(store),
        Err(error) => return Some(fail(&error, style, redactor, terminal.as_ref())),
    };
    let mut secrets = Secrets::default();
    let result = if matches!(&action, Action::Login(options) if options.status) {
        store.read(&receiver, &mut secrets).map(Outcome::Status)
    } else {
        let Ok(runtime) = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
        else {
            terminal.stderr(&style.error(
                Code::LoginFailed,
                fixed!("The sign-in runtime could not start."),
                redactor,
            ));
            return Some(ExitCode::FAILURE);
        };
        let stop = watch::Sender::new(false);
        let mut stopped = stop.subscribe();
        let interaction = LoginInteraction {
            terminal,
            redactor,
            opener: &SystemBrowser,
            stop: &stop,
        };
        let result = runtime.block_on(async {
            tokio::select! {
                biased;
                _ = stopped.wait_for(|stop| *stop) => Err(mokly_login::Error::Cancelled),
                result = execute(action, &receiver, store, &interaction, &mut secrets) => result,
            }
        });
        runtime.shutdown_background();
        result
    };
    let redactor = redactor.clone().with_secrets(secrets.values());
    let text = match result {
        Ok(Outcome::Status(login)) => login_output::status(&receiver, login.as_ref(), &redactor),
        Ok(Outcome::SignedIn(login)) => {
            terminal.stdout(&SafeText::from(fixed!("Signed in.\n")));
            login_output::status(&receiver, Some(&login), &redactor)
        }
        Ok(Outcome::Logout(mokly_login::Logout::AlreadySignedOut)) => {
            login_output::status(&receiver, None, &redactor)
        }
        Ok(Outcome::Logout(mokly_login::Logout::SignedOut { revoke_warning })) => {
            if let Some(error) = revoke_warning {
                terminal.stderr(&login_output::revoke_warning(&error, style, &redactor));
            }
            redactor.redact(
                &Message::new()
                    .fixed(fixed!("Signed out of "))
                    .input(&receiver)
                    .fixed(fixed!(".\n")),
            )
        }
        Err(error) => return Some(fail(&error, style, &redactor, terminal.as_ref())),
    };
    terminal.stdout(&text);
    Some(ExitCode::SUCCESS)
}

async fn execute(
    action: Action<'_>,
    receiver: &Receiver,
    store: Arc<dyn CredentialStore>,
    interaction: &LoginInteraction<'_>,
    secrets: &mut Secrets,
) -> Result<Outcome> {
    let client = Client::new(store)?;
    match action {
        Action::Login(options) => {
            let label = host_name();
            let sign_in = SignIn {
                extra_scopes: options.scope.as_deref(),
                device_label: label.as_deref(),
                no_browser: options.no_browser,
            };
            client
                .sign_in(receiver, &sign_in, interaction, secrets)
                .await
                .map(Outcome::SignedIn)
        }
        Action::Logout => client.logout(receiver, secrets).await.map(Outcome::Logout),
    }
}

fn fail(
    error: &mokly_login::Error,
    style: &Style,
    redactor: &Redactor,
    terminal: &dyn Terminal,
) -> ExitCode {
    terminal.stderr(&login_output::failure(error, style, redactor));
    ExitCode::FAILURE
}
