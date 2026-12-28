//! Compose the system services of the hidden MCP command, and serve standard
//! input and output.

use std::env;
use std::error::Error;
use std::fmt;
use std::io;
use std::process::ExitCode;
use std::sync::Arc;
use std::time::Duration;

use mokly_cli::output::{Mode, Style, warning_line};
use mokly_cli::redaction::{Message, Redactor, SafeText};
use mokly_cli::version::VERSION;
use mokly_cli::warnings::{WarningLayer, Warnings};
use mokly_mcp::BoxFuture;
use mokly_mcp::browser::{
    BrowserLookup, ChromiumCapture, MACOS_BUNDLES, ServerProcess, SystemExecutables,
};
use mokly_mcp::serve::{HttpServe, ServeOrigin};
use mokly_mcp::server::{McpServer, StdioServer};
use mokly_mcp::tools::McpTools;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_platform::processes::SystemProcessGroups;
use rustix::process::geteuid;
use tokio::io::{BufReader, stdin, stdout};
use tokio::signal::unix::{SignalKind, signal};
use tracing_subscriber::{Registry, layer::SubscriberExt};

use crate::terminal::Terminal;

/// The longest wait for blocking work when the command ends: a read of standard
/// input that does not end after standard output failed or after a signal, or
/// a write of an answer that the client does not read.
const SHUTDOWN_WAIT: Duration = Duration::from_secs(2);

/// Writes each warning of the server as one plain, redacted warning line on
/// standard error, which the MCP client may log.
struct PlainWarnings {
    terminal: Arc<dyn Terminal>,
    style: Style,
    redactor: Redactor,
}

impl Warnings for PlainWarnings {
    fn warning(&self, text: &str) {
        self.terminal.stderr(&warning_line(
            &self.style,
            &Message::new().input(text),
            &self.redactor,
            false,
        ));
    }
}

/// Serve until standard input ends or a SIGTERM, SIGINT or SIGHUP comes, then
/// stop each running call and exit 0. Exit 1 with one error line when the
/// runtime, the signal handlers or the HTTP client cannot start, or when
/// standard input or standard output fails. Each warning of the Mokly crates
/// is one plain warning line on standard error.
pub(super) fn run(terminal: Arc<dyn Terminal>, style: &Style, redactor: &Redactor) -> ExitCode {
    let warnings = PlainWarnings {
        terminal: terminal.clone(),
        style: Style {
            mode: Mode::Plain,
            ..style.clone()
        },
        redactor: redactor.clone(),
    };
    let _ = tracing::subscriber::set_global_default(
        Registry::default().with(WarningLayer::new(Arc::new(warnings))),
    );
    let runtime = match tokio::runtime::Builder::new_multi_thread()
        .worker_threads(2)
        .enable_all()
        .build()
    {
        Ok(runtime) => runtime,
        Err(error) => {
            terminal.stderr(&error_line(
                redactor,
                fixed!("[mokly/mcp] the runtime could not start: "),
                &error,
            ));
            return ExitCode::FAILURE;
        }
    };
    let stop = {
        let _context = runtime.enter();
        stop_signals()
    };
    let stop = match stop {
        Ok(stop) => stop,
        Err(error) => {
            terminal.stderr(&error_line(
                redactor,
                fixed!("[mokly/mcp] the signal handlers could not start: "),
                &error,
            ));
            return ExitCode::FAILURE;
        }
    };
    let served = runtime.block_on(serve(stop));
    runtime.shutdown_timeout(SHUTDOWN_WAIT);
    match served {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            terminal.stderr(&error_line(redactor, fixed!(""), &error));
            ExitCode::FAILURE
        }
    }
}

/// One error line of the command: its fixed words, then the error, which is
/// input.
fn error_line(redactor: &Redactor, words: Fixed, error: &dyn fmt::Display) -> SafeText {
    redactor.redact(&Message::new().fixed(words).input(error).fixed(fixed!("\n")))
}

/// A future that completes at the first SIGTERM, SIGINT or SIGHUP. The
/// handlers take these signals from their start, before the server reads its
/// input, so no such signal ends the process without its cleanup.
fn stop_signals() -> io::Result<BoxFuture<'static, ()>> {
    let mut terminate = signal(SignalKind::terminate())?;
    let mut interrupt = signal(SignalKind::interrupt())?;
    let mut hangup = signal(SignalKind::hangup())?;
    Ok(Box::pin(async move {
        tokio::select! {
            _ = terminate.recv() => {}
            _ = interrupt.recv() => {}
            _ = hangup.recv() => {}
        }
    }))
}

/// Read the settings of the environment, compose the server, and serve until
/// the input ends or `stop` completes. Each browser gets the variables of the
/// environment that it needs, and it starts without Chromium's sandbox when
/// the effective user is root.
async fn serve(stop: BoxFuture<'static, ()>) -> Result<(), Box<dyn Error>> {
    let origin = ServeOrigin::from_setting(env::var_os("MOKLY_SERVE_ORIGIN").as_deref());
    let bundles: &'static [&'static str] = if cfg!(target_os = "macos") {
        &MACOS_BUNDLES
    } else {
        &[]
    };
    let lookup = BrowserLookup::new(
        env::var_os("MOKLY_BROWSER"),
        env::var_os("PATH"),
        bundles,
        Arc::new(SystemExecutables),
    );
    let server = ServerProcess {
        environment: env::vars_os().collect(),
        root: geteuid().is_root(),
    };
    let capture = ChromiumCapture::new(lookup, Arc::new(SystemProcessGroups), server);
    let tools = McpTools::new(origin, Arc::new(HttpServe::new()?), Arc::new(capture));
    let server: &dyn McpServer = &StdioServer::new(Arc::new(tools), VERSION);
    server
        .serve(&mut BufReader::new(stdin()), &mut stdout(), stop)
        .await?;
    Ok(())
}
