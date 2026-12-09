//! Compose the system services of the hidden MCP command, and serve standard
//! input and output.

use std::env;
use std::error::Error;
use std::process::ExitCode;
use std::sync::Arc;
use std::time::Duration;

use mokly_cli::version::VERSION;
use mokly_mcp::browser::{BrowserLookup, ChromiumCapture, MACOS_BUNDLES, SystemExecutables};
use mokly_mcp::serve::{HttpServe, ServeOrigin};
use mokly_mcp::server::{McpServer, StdioServer};
use mokly_mcp::tools::McpTools;
use mokly_platform::processes::SystemProcessGroups;
use tokio::io::{BufReader, stdin, stdout};

use crate::terminal::Terminal;

/// The longest wait for blocking work when the command ends, such as a read
/// of standard input that does not end after standard output failed.
const SHUTDOWN_WAIT: Duration = Duration::from_secs(2);

/// Serve until standard input ends, then exit 0. Exit 1 with one error line
/// when the runtime or the HTTP client cannot start, or standard output fails.
pub(super) fn run(terminal: &dyn Terminal) -> ExitCode {
    let runtime = match tokio::runtime::Builder::new_multi_thread()
        .worker_threads(2)
        .enable_all()
        .build()
    {
        Ok(runtime) => runtime,
        Err(error) => {
            terminal.stderr(&format!(
                "[mokly/mcp] the runtime could not start: {error}\n"
            ));
            return ExitCode::FAILURE;
        }
    };
    let served = runtime.block_on(serve());
    runtime.shutdown_timeout(SHUTDOWN_WAIT);
    match served {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            terminal.stderr(&format!("{error}\n"));
            ExitCode::FAILURE
        }
    }
}

/// Read the settings of the environment, compose the server, and serve.
async fn serve() -> Result<(), Box<dyn Error>> {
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
    let capture = ChromiumCapture::new(lookup, Arc::new(SystemProcessGroups));
    let tools = McpTools::new(origin, Arc::new(HttpServe::new()?), Arc::new(capture));
    let server: &dyn McpServer = &StdioServer::new(Arc::new(tools), VERSION);
    server
        .serve(&mut BufReader::new(stdin()), &mut stdout())
        .await?;
    Ok(())
}
