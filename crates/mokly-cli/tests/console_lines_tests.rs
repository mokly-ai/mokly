//! A Windows console that prints ANSI sequences as text gets full lines, and each
//! command leaves the output mode of the console as it was.

#![cfg(windows)]

#[path = "process_support/cache.rs"]
mod cache;
#[path = "process_support/small_catalogue.rs"]
mod small_catalogue;

use std::env;
use std::fs::{File, OpenOptions};
use std::mem;
use std::os::windows::io::AsRawHandle;
use std::path::Path;
use std::process::{self, Command, Output, Stdio};

use tempfile::TempDir;
use windows_sys::Win32::System::Console::{
    AllocConsole, COORD, ENABLE_PROCESSED_OUTPUT, ENABLE_VIRTUAL_TERMINAL_PROCESSING,
    ENABLE_WRAP_AT_EOL_OUTPUT, FreeConsole, GetConsoleMode, GetConsoleScreenBufferInfo,
    ReadConsoleOutputCharacterW, SetConsoleMode,
};

use cache::Cache;
use small_catalogue::fixture;

const PROBE_ENV: &str = "MOKLY_TEST_CONSOLE_LINES_PROBE";
/// The exit code of a probe that made each check, which the test runner never gives.
const CHECKED: i32 = 77;
const TEXT_ONLY: u32 = ENABLE_PROCESSED_OUTPUT | ENABLE_WRAP_AT_EOL_OUTPUT;

/// The probe replaces the console of its process, so it runs in a child.
#[test]
fn a_console_that_prints_sequences_as_text_gets_full_lines_without_colour() {
    let output = Command::new(env::current_exe().unwrap())
        .args(["--exact", "console_probe", "--nocapture"])
        .env(PROBE_ENV, "1")
        .output()
        .unwrap();
    assert_eq!(
        output.status.code(),
        Some(CHECKED),
        "{}\n{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
}

#[test]
fn console_probe() {
    if env::var_os(PROBE_ENV).is_none() {
        return;
    }
    // SAFETY: the calls take no pointer. The process gets a console of its own.
    let own_console = unsafe {
        FreeConsole();
        AllocConsole()
    };
    assert_ne!(own_console, 0);
    let console = OpenOptions::new()
        .read(true)
        .write(true)
        .open("CONOUT$")
        .unwrap();
    let root = TempDir::new().unwrap();
    fixture(root.path());
    let cache = Cache::new();
    let write_only = OpenOptions::new().write(true).open("CONOUT$").unwrap();
    let run = |mode: u32, stdout: &File, arguments: &[&str], succeeds: bool| {
        let start = cursor(&console);
        // SAFETY: the handle is open.
        assert_ne!(unsafe { SetConsoleMode(console.as_raw_handle(), mode) }, 0);
        let stdout = Stdio::from(stdout.try_clone().unwrap());
        let build = build(root.path(), &cache, stdout, &console, arguments);
        assert_eq!(build.status.success(), succeeds);
        let mut after = 0;
        // SAFETY: the handle is open, and `after` is a valid place for the result.
        assert_ne!(
            unsafe { GetConsoleMode(console.as_raw_handle(), &mut after) },
            0
        );
        assert_eq!(after, mode, "{arguments:?}");
        shown(&console, start)
    };
    let label = |text: &str| text.matches("Loading configuration").count();

    let lines = run(TEXT_ONLY, &console, &["--no-changes"], true);
    assert_eq!(label(&lines), 2, "{lines}");
    assert!(lines.contains("Built Mokly"), "{lines}");
    let redirected = run(TEXT_ONLY, &write_only, &["--no-changes"], true);
    assert_eq!(label(&redirected), 2, "{redirected}");
    let failure = run(TEXT_ONLY, &console, &["--config", "missing.json"], false);
    assert!(failure.contains("[mokly/"), "{failure}");
    for text in [&lines, &redirected, &failure] {
        for sequence in ["\u{1b}", "\u{2190}", "[2K", "[0m"] {
            assert!(!text.contains(sequence), "{sequence:?} in {text}");
        }
    }

    // The pipe keeps its colour, because only the console cannot show it.
    let piped = build(
        root.path(),
        &cache,
        Stdio::piped(),
        &console,
        &["--no-changes"],
    );
    let piped = String::from_utf8(piped.stdout).unwrap();
    assert!(piped.contains("\x1b[32m+\x1b[0m Built Mokly"), "{piped:?}");

    let ansi = TEXT_ONLY | ENABLE_VIRTUAL_TERMINAL_PROCESSING;
    let rows = run(ansi, &console, &["--no-changes"], true);
    assert_eq!(label(&rows), 1, "{rows}");
    process::exit(CHECKED);
}

/// Run a rich build that writes its errors to `console`.
fn build(root: &Path, cache: &Cache, stdout: Stdio, console: &File, arguments: &[&str]) -> Output {
    Command::new(env!("CARGO_BIN_EXE_mokly"))
        .arg("build")
        .args(arguments)
        .current_dir(root)
        .envs(cache.environment())
        .env("MOKLY_OUTPUT", "rich")
        .env("MOKLY_VIEWER_DIST", root.join("viewer"))
        .env_remove("MOKLY_PROGRESS")
        .env_remove("MOKLY_SIDECARS")
        .env_remove("MOKLY_TEST_STATIC_COLUMNS")
        .env_remove("NO_COLOR")
        .env_remove("FORCE_COLOR")
        .env_remove("TERM")
        .stdin(Stdio::null())
        .stdout(stdout)
        .stderr(console.try_clone().unwrap())
        .spawn()
        .unwrap()
        .wait_with_output()
        .unwrap()
}

fn cursor(console: &File) -> COORD {
    // SAFETY: the handle is open, and `screen` is a valid place for the result.
    unsafe {
        let mut screen = mem::zeroed();
        assert_ne!(
            GetConsoleScreenBufferInfo(console.as_raw_handle(), &mut screen),
            0
        );
        screen.dwCursorPosition
    }
}

/// The text of the console from `start` on.
fn shown(console: &File, start: COORD) -> String {
    let mut text = [0; 4096];
    let mut length = 0;
    // SAFETY: the handle is open, and the buffer is as long as the call says.
    let read = unsafe {
        ReadConsoleOutputCharacterW(
            console.as_raw_handle(),
            text.as_mut_ptr(),
            text.len() as u32,
            start,
            &mut length,
        )
    };
    assert_ne!(read, 0);
    String::from_utf16_lossy(&text[..length as usize])
}
