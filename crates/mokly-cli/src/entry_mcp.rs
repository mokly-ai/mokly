//! Compose the system services of the hidden MCP command, and serve standard
//! input and output.

use std::env;
use std::error::Error;
use std::fmt;
use std::io;
use std::panic::{self, PanicHookInfo};
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::sync::Arc;
use std::time::Duration;

use mokly_cli::output::{Mode, Style, warning_line};
use mokly_cli::redaction::{Message, Redactor, SafeText};
use mokly_cli::version::VERSION;
use mokly_cli::warnings::{WarningLayer, Warnings};
use mokly_mcp::BoxFuture;
use mokly_mcp::browser::{
    BrowserCapture, BrowserLookup, ChromiumCapture, MACOS_BUNDLES, ServerProcess, SystemExecutables,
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

impl PlainWarnings {
    fn write(&self, message: &Message) {
        self.terminal
            .stderr(&warning_line(&self.style, message, &self.redactor, false));
    }

    /// Write the place and the message of a panic, which are input.
    fn panicked(&self, panic: &PanicHookInfo) {
        let mut message = Message::new().fixed(fixed!("The server panicked"));
        if let Some(place) = panic.location() {
            message = message.fixed(fixed!(" at ")).input(place);
        }
        if let Some(text) = panic.payload_as_str() {
            message = message.fixed(fixed!(": ")).input(text);
        }
        self.write(&message);
    }
}

impl Warnings for PlainWarnings {
    fn warning(&self, text: &str) {
        self.write(&Message::new().input(text));
    }
}

/// Serve until standard input ends or a SIGTERM, SIGINT or SIGHUP comes, then
/// stop each running call and exit 0. Exit 1 with one error line when the
/// runtime, the signal handlers or the HTTP client cannot start, or when
/// standard input or standard output fails. Each warning of the Mokly crates
/// and each panic is one plain warning line on standard error.
pub(super) fn run(terminal: Arc<dyn Terminal>, style: &Style, redactor: &Redactor) -> ExitCode {
    let warnings = Arc::new(PlainWarnings {
        terminal: terminal.clone(),
        style: Style {
            mode: Mode::Plain,
            ..style.clone()
        },
        redactor: redactor.clone(),
    });
    let _ = tracing::subscriber::set_global_default(
        Registry::default().with(WarningLayer::new(warnings.clone())),
    );
    panic::set_hook(Box::new(move |panic| warnings.panicked(panic)));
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

/// The nearest folder from `folder` upward that holds a `.git` entry.
fn checkout(folder: &Path) -> Option<PathBuf> {
    let root = folder
        .ancestors()
        .find(|ancestor| ancestor.join(".git").exists())?;
    Some(root.to_owned())
}

/// Read the settings of the environment, compose the server, and serve until
/// the input ends or `stop` completes. Each browser gets the variables of the
/// environment that it needs, and it starts without Chromium's sandbox when
/// the effective user is root. No browser writes into the checkout of the
/// working directory.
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
        checkout: env::current_dir().ok().and_then(|folder| checkout(&folder)),
    };
    let capture = ChromiumCapture::new(lookup, Arc::new(SystemProcessGroups), server);
    let capture: Arc<dyn BrowserCapture> = Arc::new(capture);
    #[cfg(debug_assertions)]
    let capture = crate::test_faults::capture::capture(capture);
    let tools = McpTools::new(origin, Arc::new(HttpServe::new()?), capture);
    let server: &dyn McpServer = &StdioServer::new(Arc::new(tools), VERSION);
    server
        .serve(&mut BufReader::new(stdin()), &mut stdout(), stop)
        .await?;
    Ok(())
}
