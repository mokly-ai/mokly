//! Serve composition root: validate, install signals, reserve the URL, and close.

use std::env;
use std::io::IsTerminal;
use std::process::ExitCode;
use std::sync::{Arc, Mutex};

use mokly_cli::build_output;
use mokly_cli::cancellation::{Cancellation, ServeCancellation};
use mokly_cli::codes::Code;
use mokly_cli::grammar::{Common, Serve};
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::{Message, Redactor};
use mokly_cli::{computed_values::ServeUrl, serve_errors, serve_output};
use mokly_server::entropy::{Entropy, RandomEntropy};
use mokly_server::error::{InternalError, ServerError};
use mokly_server::runtime::{ServerRuntime, TokioServer};
use tokio::sync::watch;

use crate::serve_candidates::{CandidateWork, ManualCandidates};
use crate::serve_delivery::{self, StateInputs};
use crate::serve_git::{ServeGit, SystemRunners};
use crate::serve_lifecycle::{self, ServeLifecycle};
use crate::serve_lifeline::Lifeline;
use crate::serve_progress::{Progress, ServeProgress};
use crate::serve_rebuild::{self, ManualRebuilds, ServeActions};
use crate::serve_reporter::ServeLines;
use crate::serve_services::{ServeOutput, ServeServices};
use crate::serve_terminal::ServeTerminal;
use crate::serve_timing::ServeTiming;
use crate::serve_warnings::{ServeWarnings, WarningScopes};
use crate::terminal::{Screen, Terminal};
use crate::{render_runtime, serve_controls, serve_preparation, serve_shutdown, serve_signals};

/// Run Serve through startup, HTTP delivery, and ordered shutdown.
pub(super) fn run(
    common: &Common,
    options: &Serve,
    style: &Style,
    redactor: Arc<Redactor>,
    reporter_output: Arc<ServeTerminal>,
    lifeline: Lifeline,
) -> ExitCode {
    let terminal: Arc<dyn Terminal> = reporter_output.clone();
    let entropy: Arc<dyn Entropy> = Arc::new(RandomEntropy);
    let cache = render_runtime::cache();
    let Some(mut timing) = ServeTiming::start(
        common,
        style,
        &redactor,
        &terminal,
        entropy.as_ref(),
        cache.clone(),
    ) else {
        return ExitCode::FAILURE;
    };
    let cwd = match env::current_dir() {
        Ok(cwd) => cwd,
        Err(error) => {
            let message = Message::new().input(error);
            terminal.stderr(&style.error(Code::ConfigInvalid, message, &redactor));
            return ExitCode::FAILURE;
        }
    };
    let cancellation: Arc<dyn Cancellation> = Arc::new(ServeCancellation::default());
    let progress = Arc::new(ServeProgress::new(
        style.clone(),
        terminal,
        cancellation.clone(),
        redactor.clone(),
        Screen::stdout() == Screen::Rows,
    ));
    let diagnostics = progress.clone().diagnostics();
    let terminal: Arc<dyn Terminal> = progress.clone();
    let progress: Arc<dyn Progress> = progress;
    let warnings: Arc<dyn WarningScopes> = Arc::new(ServeWarnings::new(
        cancellation.clone(),
        terminal.clone(),
        style.clone(),
        redactor.clone(),
    ));
    let attempt = warnings.begin();
    let (rebuild, requests, rebuilds) = serve_rebuild::queue();
    let reporter = Arc::new(ServeLines {
        rebuild: (!options.no_watch).then(|| rebuild.clone()),
        cwd: cwd.clone(),
        cancellation: cancellation.clone(),
        terminal: terminal.clone(),
        style: style.clone(),
        redactor: redactor.clone(),
    });
    let services = match ServeServices::new(
        &cwd,
        common,
        diagnostics,
        cancellation.clone(),
        cache,
        ServeOutput {
            terminal: terminal.clone(),
            style: style.clone(),
            redactor: redactor.clone(),
        },
        !options.no_watch,
    ) {
        Ok(services) => services,
        Err(error) => {
            reporter.preparation_failed(attempt.as_ref(), &error);
            return ExitCode::FAILURE;
        }
    };
    let (workers, runtime) = match serve_lifecycle::runtime() {
        Ok(runtime) => runtime,
        Err(error) => {
            let message = Message::new().input(error);
            terminal.stderr(&style.error(Code::ServerFailed, message, &redactor));
            return ExitCode::FAILURE;
        }
    };
    let result = runtime.block_on(async {
        let (stop, receiver) = watch::channel(false);
        let signals = match serve_signals::install(stop.clone(), lifeline) {
            Ok(signals) => signals,
            Err(source) => return Err(ServerError::Internal(InternalError::Io { source })),
        };
        let animation = serve_lifecycle::animate(progress.clone(), receiver.clone());
        let phase = Arc::new(serve_shutdown::Phase::default());
        let git = Arc::new(ServeGit::new(Arc::new(SystemRunners)));
        let lifecycle = Arc::new(ServeLifecycle {
            eager: Some(services.eager.clone()),
            git: git.clone(),
            watch: Mutex::new(None),
            cancellation: cancellation.clone(),
            pool: services.pool.clone(),
        });
        let candidates = Arc::new(ManualCandidates::new(lifecycle.clone()));
        let shutdown = serve_shutdown::start(receiver.clone(), candidates.clone(), phase.clone());
        let mut reserved = None;
        let result = async {
            let watching = {
                let mut slot = lifecycle
                    .watch
                    .lock()
                    .unwrap_or_else(|error| error.into_inner());
                if !phase.starting() || *receiver.borrow() {
                    return Ok(ExitCode::SUCCESS);
                }
                let watching = serve_preparation::watching(&services, options.no_watch)?;
                *slot = watching.clone();
                watching
            };
            let states = serve_delivery::states(StateInputs {
                services: &services,
                common,
                host_origin: options.host_origin.clone(),
                style,
                entropy: entropy.clone(),
                git,
                warnings: warnings.clone(),
                progress: progress.clone(),
                reporter: reporter.clone(),
                cancellation: cancellation.clone(),
                terminal: terminal.clone(),
                redactor: redactor.clone(),
            })?;
            let Some(preparing) = candidates.enter() else {
                return Ok(ExitCode::SUCCESS);
            };
            let prepared = match serve_preparation::initial(
                services.preparation.clone(),
                watching.clone(),
                attempt.clone(),
                &cwd,
                common,
            )
            .await
            {
                Ok(Ok(prepared)) => prepared,
                Ok(Err(error)) => {
                    if *receiver.borrow() {
                        return Ok(ExitCode::SUCCESS);
                    }
                    reporter.preparation_failed(attempt.as_ref(), &error);
                    return Ok(ExitCode::FAILURE);
                }
                Err(_) if *receiver.borrow() => return Ok(ExitCode::SUCCESS),
                Err(source) => return Err(source),
            };
            drop(preparing);
            if *receiver.borrow() {
                return Ok(ExitCode::SUCCESS);
            }
            let snapshot = states.create(&prepared, 1, attempt.clone())?;
            let (configuration, summary) = serve_preparation::summary(prepared);
            let base = snapshot.index.base.clone().unwrap_or_default();
            let delivery = serve_delivery::create(
                snapshot,
                workers,
                entropy.clone(),
                reporter.clone(),
                options,
                rebuilds.clone(),
                &services,
            );
            let publications = delivery.publications;
            let background = delivery.background;
            let app = delivery.app;
            let transport: &dyn ServerRuntime = &TokioServer;
            let server = transport.bind(options.port.unwrap_or(4173)).await?;
            let url = ServeUrl(server.address());
            let interactive =
                style.mode == Mode::Rich && !options.no_watch && std::io::stdin().is_terminal();
            let layout = serve_output::ready(
                style,
                url,
                &configuration,
                &base,
                !options.no_watch,
                interactive,
                &redactor,
            );
            if *receiver.borrow()
                || !phase.serve(&|| {
                    progress.ready(&layout);
                    reporter_output.ready(url);
                    attempt.finish(&summary.warnings, false, &|warnings| {
                        terminal.stderr(&build_output::warnings(style, warnings, &redactor));
                        terminal.stdout(&serve_output::catalogue(
                            style,
                            &summary,
                            timing.elapsed(),
                        ));
                    });
                })
            {
                reserved = Some(server);
                return Ok(ExitCode::SUCCESS);
            }
            timing.ready();
            services.head_published();
            if options.open {
                serve_controls::open(&url.to_string(), style, &redactor, terminal.as_ref());
            }
            let controls = serve_controls::start(
                interactive,
                serve_controls::Controls {
                    stop: stop.clone(),
                    rebuild,
                    url: url.to_string(),
                    layout,
                    clears: Screen::stdout() != Screen::FullLines,
                    style: style.clone(),
                    redactor: redactor.clone(),
                    terminal: terminal.clone(),
                },
            );
            let actions: &dyn ServeActions = &ManualRebuilds {
                activity: Some(services.activity()),
                warnings: warnings.clone(),
                watching,
                candidates: candidates.clone(),
                preparation: services.preparation.clone(),
                states,
                publications: publications.clone(),
                writer: publications,
                reporter: reporter.clone(),
                rebuilds,
                cwd: cwd.clone(),
                options: common.clone(),
            };
            let background_stop = receiver.clone();
            let background = tokio::spawn(async move {
                background.run(background_stop).await;
            });
            let result = actions
                .run(Box::pin(server.run(app, receiver, candidates)), requests)
                .await;
            stop.send_replace(true);
            let _ = background.await;
            if let Some(controls) = controls {
                let _ = controls.await;
            }
            result.map(|()| ExitCode::SUCCESS)
        }
        .await;
        if result.is_err() {
            reporter.terminating_failure(warnings.as_ref());
        }
        stop.send_replace(true);
        let shutdown = shutdown.await;
        let _ = animation.await;
        signals.abort();
        let finished = serve_shutdown::finish(shutdown);
        drop(reserved);
        finished?;
        result
    });
    result.unwrap_or_else(|error| {
        terminal.stderr(&serve_errors::failure(style, &error, &redactor));
        ExitCode::FAILURE
    })
}
