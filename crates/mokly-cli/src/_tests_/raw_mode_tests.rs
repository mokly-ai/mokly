//! Raw mode gives a Windows console its own input mode back.

use std::env;
use std::fs::OpenOptions;
use std::os::windows::io::AsRawHandle;
use std::process::{self, Command};
use std::sync::Arc;

use windows_sys::Win32::Foundation::HANDLE;
use windows_sys::Win32::System::Console::{
    AllocConsole, ENABLE_ECHO_INPUT, ENABLE_LINE_INPUT, ENABLE_PROCESSED_INPUT,
    ENABLE_WINDOW_INPUT, FreeConsole, GetConsoleMode, STD_INPUT_HANDLE, SetConsoleMode,
    SetStdHandle,
};

use super::RawMode;
use crate::terminal::SystemTerminal;

const PROBE_ENV: &str = "MOKLY_TEST_CONSOLE_PROBE";
/// The exit code of a probe that made each check, which the test runner never gives.
const CHECKED: i32 = 77;
const COOKED: u32 = ENABLE_ECHO_INPUT | ENABLE_LINE_INPUT | ENABLE_PROCESSED_INPUT;

fn mode(console: HANDLE) -> u32 {
    let mut flags = 0;
    // SAFETY: the test keeps the console handle open.
    assert_ne!(unsafe { GetConsoleMode(console, &mut flags) }, 0);
    flags
}

/// The probe replaces the console and the standard input of its process, so it runs in a child.
#[test]
fn raw_mode_restores_each_input_mode_of_the_console_also_on_a_second_run() {
    let (_, module) = module_path!().split_once("::").unwrap();
    let output = Command::new(env::current_exe().unwrap())
        .args([
            "--exact",
            &format!("{module}::console_probe"),
            "--nocapture",
        ])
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
    let input = OpenOptions::new()
        .read(true)
        .write(true)
        .open("CONIN$")
        .unwrap();
    let console = input.as_raw_handle();
    // SAFETY: the handle stays open until the end of the test.
    assert_ne!(unsafe { SetStdHandle(STD_INPUT_HANDLE, console) }, 0);
    for flags in [
        COOKED,
        ENABLE_LINE_INPUT | ENABLE_PROCESSED_INPUT,
        ENABLE_LINE_INPUT | ENABLE_ECHO_INPUT | ENABLE_WINDOW_INPUT,
        ENABLE_PROCESSED_INPUT,
    ] {
        // SAFETY: the handle is open.
        assert_ne!(unsafe { SetConsoleMode(console, flags) }, 0);
        let before = mode(console);
        assert_eq!(before & (COOKED | ENABLE_WINDOW_INPUT), flags);
        let raw = RawMode::enable(Arc::new(SystemTerminal::default())).unwrap();
        assert_eq!(mode(console) & COOKED, 0);
        raw.restore().run();
        assert_eq!(mode(console), before, "the first run for {flags:#x}");
        drop(raw);
        assert_eq!(mode(console), before, "the second run for {flags:#x}");
        drop(RawMode::enable(Arc::new(SystemTerminal::default())).unwrap());
        assert_eq!(mode(console), before, "only the drop for {flags:#x}");
    }
    process::exit(CHECKED);
}
