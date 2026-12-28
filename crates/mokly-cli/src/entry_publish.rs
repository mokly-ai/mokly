//! Publication composition root with signal handling installed before Git work.

use std::env;
use std::process::ExitCode;
use std::sync::Arc;
use std::time::Instant;

use async_trait::async_trait;
use mokly_catalogue::config::Loader;
use mokly_catalogue::working_tree::WorkingTree;
use mokly_cli::codes::Code;
use mokly_cli::grammar;
use mokly_cli::output::Style;
use mokly_cli::publication::build::SystemDirectories;
use mokly_cli::publication::command::{Command, Options, Publish, Upload};
use mokly_cli::publication::error::{Error, Result};
use mokly_cli::publication_signals::PublicationSignals;
use mokly_cli::publish_errors;
use mokly_cli::redaction::{Message, Redactor};
use mokly_cli::static_build::{Phase, Phases};
use mokly_cli::version::VERSION;
use mokly_git::control;
use mokly_git::system::SystemRunner;
use mokly_login::{DEFAULT_RECEIVER, Receiver};
use mokly_model::fixed;
use mokly_platform::processes::SystemProcessGroups;
use mokly_publish::accounting::Receipt;
use mokly_publish::checkout::GitCheckout;
use mokly_publish::error;
use mokly_publish::exchange::{Client, RefreshToken};
use mokly_publish::hints::SystemOutputHints;
use mokly_publish::http::{Http, ReqwestHttp};
use mokly_publish::identity::ActionsContext;
use mokly_publish::runtime::Cancellation;
use mokly_publish::runtime::SystemClock;
use mokly_publish::settings::Settings;
use mokly_publish::snapshot::Prepared;

use crate::interrupts::Interrupts;
use crate::one_shot::{Lines, command_output};
use crate::publication_runtime;
use crate::publication_target::{Credential, StoredLogin, Target};
use crate::terminal::Terminal;
use crate::{command_diagnostics, render_runtime, serve_trace};

/// Run a publication with the native temporary directory and signal setup.
pub(super) fn run(
    publish: &grammar::Publish,
    style: &Style,
    redactor: Arc<Redactor>,
    terminal: Arc<dyn Terminal>,
) -> ExitCode {
    let (progress, terminal) = command_output(style, publish.common.debug_timings, terminal);
    let cache = render_runtime::cache();
    if publish.common.debug_timings {
        serve_trace::install(
            terminal.clone(),
            format!("publish-{}", std::process::id()),
            redactor.clone(),
            cache.clone(),
        );
    }
    let timing = tracing::info_span!("publish", status = "error").entered();
    let started = Instant::now();
    let interrupts = match Interrupts::new() {
        Ok(interrupts) => interrupts,
        Err(error) => {
            timing.exit();
            let message = Message::new().text(&error.text());
            terminal.stderr(&style.error(Code::UploadFailed, message, &redactor));
            return ExitCode::FAILURE;
        }
    };
    let cancellation = PublicationSignals {
        signals: interrupts.cancellation.clone(),
        token: interrupts.publication.clone(),
    };
    let endpoint = publish.endpoint.as_deref().unwrap_or(DEFAULT_RECEIVER);
    let directory = match env::current_dir() {
        Ok(directory) => directory,
        Err(_) => {
            timing.exit();
            terminal.stderr(&style.error(
                Code::GitFailed,
                fixed!("The working directory could not be read."),
                &redactor,
            ));
            return ExitCode::FAILURE;
        }
    };
    let receiver = Receiver::resolve(Some(endpoint), None).ok();
    let credential = match Credential::resolve(
        publish.token.as_ref(),
        receiver.as_ref(),
        env::var_os("CI").is_some(),
        redactor.clone(),
        interrupts.cancellation.clone(),
    ) {
        Ok(credential) => credential,
        Err(error) => {
            timing.exit();
            terminal.stderr(&publish_errors::command(
                &error, style, &redactor, &directory,
            ));
            return ExitCode::FAILURE;
        }
    };
    let lines = Arc::new(Lines::new(
        style.clone(),
        redactor.clone(),
        terminal.clone(),
        directory.clone(),
        progress,
    ));
    let options = Options {
        directory,
        version: VERSION.to_owned(),
        repository: publish.repository.clone(),
        actions: ActionsContext {
            actions: env::var("GITHUB_ACTIONS").ok(),
            head_ref: env::var("GITHUB_HEAD_REF").ok(),
            ref_type: env::var("GITHUB_REF_TYPE").ok(),
            ref_name: env::var("GITHUB_REF_NAME").ok(),
            git_ref: env::var("GITHUB_REF").ok(),
        },
        config: publication_runtime::config(&publish.common.config),
        base: publish.common.base.clone(),
        no_changes: publish.no_changes,
        strict: publish.strict,
        owned_paths: Vec::new(),
    };
    let login = credential.stored().cloned();
    let http = if receiver.is_some_and(|receiver| receiver.is_loopback()) {
        ReqwestHttp::direct_loopback()
    } else {
        ReqwestHttp::new()
    };
    let http: Arc<dyn Http> = match http {
        Ok(http) => Arc::new(http),
        Err(_) => {
            timing.exit();
            terminal.stderr(&style.error(Code::UploadTransport, fixed!(""), &redactor));
            return ExitCode::FAILURE;
        }
    };
    let target = Target {
        endpoint,
        credential,
        project: publish.project.as_deref(),
        concurrency: publish.upload_concurrency,
        http: http.clone(),
        config: Arc::new(Loader {
            tree: Arc::new(WorkingTree),
        }),
        mode: style.mode,
        terminal: terminal.as_ref(),
    };
    let command: &dyn Publish = &Command {
        checkout: Arc::new(GitCheckout {
            hints: Arc::new(SystemOutputHints),
            runner: Arc::new(SystemRunner {
                clock: Arc::new(control::SystemClock::default()),
                cancellation: Arc::new(control::Token::default()),
                groups: Arc::new(SystemProcessGroups),
            }),
        }),
        directories: Arc::new(SystemDirectories::host()),
        output: Arc::new(publication_runtime::Output {
            style: style.clone(),
            redactor: redactor.clone(),
            common: publish.common.clone(),
            cancellation: interrupts.cancellation.clone(),
            pool: interrupts.pool.clone(),
            phases: lines.clone(),
            cache,
        }),
        reporter: lines.clone(),
        clock: Arc::new(SystemClock),
        exchange: Arc::new(Uploading {
            phases: lines.clone(),
            login,
            exchange: Client {
                http,
                clock: Arc::new(SystemClock),
                reporter: lines.clone(),
            },
        }),
    };
    let runtime = match tokio::runtime::Builder::new_multi_thread()
        .worker_threads(2)
        .enable_all()
        .build()
    {
        Ok(runtime) => runtime,
        Err(_) => {
            timing.exit();
            terminal.stderr(&style.error(
                Code::UploadFailed,
                fixed!("The publication runtime could not start."),
                &redactor,
            ));
            return ExitCode::FAILURE;
        }
    };
    let result =
        publication_runtime::finish(runtime, command.run(&options, &target, &cancellation));
    lines.clear();
    match result {
        Ok(receipt) => {
            timing.record("status", "ok");
            lines.published(&receipt, started.elapsed());
            ExitCode::SUCCESS
        }
        Err(error) => {
            timing.exit();
            terminal.stderr(&publish_errors::command(
                &error,
                style,
                &redactor,
                &options.directory,
            ));
            command_diagnostics::emit(&error, terminal.as_ref(), &redactor);
            if let Some(login) = target.credential.stored() {
                login.release();
            }
            ExitCode::FAILURE
        }
    }
}

struct Uploading {
    phases: Arc<dyn Phases>,
    login: Option<Arc<StoredLogin>>,
    exchange: Client,
}
#[async_trait]
impl Upload for Uploading {
    async fn publish(
        &self,
        prepared: &Prepared,
        settings: &Settings,
        cancellation: &dyn Cancellation,
    ) -> Result<Receipt> {
        self.phases.start(Phase::Uploading);
        let refresh = self
            .login
            .as_deref()
            .map(|login| -> &dyn RefreshToken<Error> { login });
        let result = self
            .exchange
            .publish_with_refresh(prepared, settings, cancellation, refresh)
            .await;
        match result {
            Err(Error::Exchange {
                source: error::Error::Unauthorized,
            }) if refresh.is_some() => Err(Error::StoredLoginUnauthorized),
            result => result,
        }
    }
}
