//! On Linux, a redrawing build reads the terminal at its stdout, also after a resize.

#![cfg(target_os = "linux")]

#[path = "process_support/cache.rs"]
mod cache;
#[path = "process_support/pseudo_terminal.rs"]
mod pseudo_terminal;
#[path = "process_support/small_catalogue.rs"]
mod small_catalogue;

use std::env;
use std::ffi::CString;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::os::fd::AsRawFd;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::PermissionsExt;
use std::path::Path;
use std::process::Stdio;
use std::thread;
use std::time::Duration;

use tempfile::TempDir;
use tokio::process::Command;

use cache::Cache;
use pseudo_terminal::terminal;
use small_catalogue::fixture;

/// Give `terminal` 24 rows of `columns` columns.
fn resize(terminal: &File, columns: libc::c_ushort) {
    let size = libc::winsize {
        ws_row: 24,
        ws_col: columns,
        ws_xpixel: 0,
        ws_ypixel: 0,
    };
    // SAFETY: the live terminal descriptor reads one initialized size.
    assert_eq!(
        unsafe { libc::ioctl(terminal.as_raw_fd(), libc::TIOCSWINSZ, &size) },
        0
    );
}

/// Read everything that a command writes to its terminal.
fn shown(mut output: File) -> tokio::task::JoinHandle<String> {
    tokio::task::spawn_blocking(move || {
        let mut bytes = Vec::new();
        let closed = output.read_to_end(&mut bytes).unwrap_err();
        assert_eq!(closed.raw_os_error(), Some(libc::EIO));
        String::from_utf8(bytes).unwrap()
    })
}

/// Run a plain redrawing build whose stdout is `stdout`, with the programs of `path`.
fn redrawing_build(
    root: &Path,
    cache: &Cache,
    arguments: &[&str],
    path: &Path,
    stdout: Stdio,
) -> tokio::process::Child {
    Command::new(env!("CARGO_BIN_EXE_mokly"))
        .arg("build")
        .args(arguments)
        .current_dir(root)
        .envs(cache.environment())
        .env("MOKLY_OUTPUT", "plain")
        .env("MOKLY_PROGRESS", "redraw")
        .env("PATH", path)
        .env("MOKLY_VIEWER_DIST", root.join("viewer"))
        .env_remove("MOKLY_SIDECARS")
        .env_remove("MOKLY_TEST_STATIC_COLUMNS")
        .stdin(Stdio::null())
        .stdout(stdout)
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()
        .unwrap()
}

#[tokio::test]
async fn redrawing_build_cuts_and_erases_open_lines_only_on_a_terminal() {
    let root = TempDir::new().unwrap();
    fixture(root.path());
    let cache = Cache::new();
    let (output, slave) = terminal();
    resize(&slave, 12);
    let build = |stdout| {
        let no_path = Path::new("");
        redrawing_build(root.path(), &cache, &["--no-changes"], no_path, stdout)
    };
    let mut child = build(Stdio::from(slave));
    let read = shown(output);
    let status = tokio::time::timeout(Duration::from_secs(15), child.wait())
        .await
        .unwrap()
        .unwrap();
    let shown = read.await.unwrap();
    assert!(status.success(), "{shown:?}");
    assert!(
        shown.starts_with("Loading con…\r\x1b[2KLoading configuration ("),
        "{shown:?}"
    );

    let child = build(Stdio::piped());
    let piped = tokio::time::timeout(Duration::from_secs(15), child.wait_with_output())
        .await
        .unwrap()
        .unwrap();
    assert!(piped.status.success(), "{piped:?}");
    let piped = String::from_utf8(piped.stdout).unwrap();
    assert!(
        piped.starts_with("Loading configuration…\rLoading configuration ("),
        "{piped:?}"
    );
    assert!(!piped.contains('\x1b'), "{piped:?}");
}

/// The first Git call holds the build between two progress lines: it reads a pipe
/// that the test opens, and the terminal gets narrower before the pipe gives a line.
#[tokio::test]
async fn redrawing_build_cuts_a_line_to_the_width_after_a_resize() {
    let root = TempDir::new().unwrap();
    fixture(root.path());
    let programs = TempDir::new().unwrap();
    let git = programs.path().join("git");
    let gate = programs.path().join("gate");
    let search = env::var_os("PATH").unwrap();
    let real = env::split_paths(&search)
        .map(|directory| directory.join("git"))
        .find(|program| program.is_file())
        .unwrap();
    for arguments in [
        &["init", "--quiet"][..],
        &["add", "mokly.config.json", "specs"],
        &[
            "-c",
            "user.name=t",
            "-c",
            "user.email=t@t.invalid",
            "commit",
            "--quiet",
            "-m",
            "base",
        ],
    ] {
        let status = Command::new(&real)
            .args(arguments)
            .current_dir(root.path())
            .status()
            .await
            .unwrap();
        assert!(status.success(), "{arguments:?}");
    }
    let script = format!(
        "#!/bin/sh\ngate=${{0%/*}}/gate\n[ -p \"$gate\" ] && read -r line <\"$gate\"\nexec '{}' \"$@\"\n",
        real.display()
    );
    fs::write(&git, script).unwrap();
    fs::set_permissions(&git, fs::Permissions::from_mode(0o755)).unwrap();
    let pipe = CString::new(gate.as_os_str().as_bytes()).unwrap();
    // SAFETY: the path ends with a NUL byte and lives until the call returns.
    assert_eq!(unsafe { libc::mkfifo(pipe.as_ptr(), 0o600) }, 0);

    let (output, slave) = terminal();
    resize(&slave, 80);
    let size = output.try_clone().unwrap();
    let cache = Cache::new();
    let mut child = redrawing_build(
        root.path(),
        &cache,
        &["--base", "HEAD"],
        programs.path(),
        Stdio::from(slave),
    );
    let read = shown(output);
    thread::spawn(move || {
        let mut held = File::options().write(true).open(&gate).unwrap();
        resize(&size, 12);
        fs::remove_file(&gate).unwrap();
        held.write_all(b"\n").unwrap();
    });
    let status = tokio::time::timeout(Duration::from_secs(15), child.wait())
        .await
        .unwrap()
        .unwrap();
    let shown = read.await.unwrap();
    assert!(status.success(), "{shown:?}");
    assert!(shown.starts_with("Loading configuration…\r"), "{shown:?}");
    assert!(shown.contains("Rendering c…\r"), "{shown:?}");
}
