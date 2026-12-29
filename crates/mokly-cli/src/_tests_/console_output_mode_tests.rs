//! A Windows console acts on ANSI sequences while Mokly writes them, and keeps
//! its own output mode for every other writer.

use std::env;
use std::fs::OpenOptions;
use std::mem;
use std::os::windows::io::AsRawHandle;
use std::process::{self, Command};

use mokly_cli::redaction::SafeText;
use mokly_model::fixed;
use windows_sys::Win32::Foundation::HANDLE;
use windows_sys::Win32::System::Console::{
    AllocConsole, COORD, ENABLE_PROCESSED_OUTPUT, ENABLE_VIRTUAL_TERMINAL_PROCESSING,
    ENABLE_WRAP_AT_EOL_OUTPUT, FreeConsole, GetConsoleMode, GetConsoleScreenBufferInfo,
    ReadConsoleOutputCharacterW, STD_OUTPUT_HANDLE, SetConsoleMode, SetStdHandle,
};

use super::AnsiOutput;
use crate::terminal::{Screen, SystemTerminal, Terminal};

const PROBE_ENV: &str = "MOKLY_TEST_CONSOLE_OUTPUT_PROBE";
/// The exit code of a probe that made each check, which the test runner never gives.
const CHECKED: i32 = 77;
const TEXT_ONLY: u32 = ENABLE_PROCESSED_OUTPUT | ENABLE_WRAP_AT_EOL_OUTPUT;

fn mode(console: HANDLE) -> u32 {
    let mut flags = 0;
    // SAFETY: the test keeps the console handle open.
    assert_ne!(unsafe { GetConsoleMode(console, &mut flags) }, 0);
    flags
}

/// The text of the row that holds the cursor.
fn row(console: HANDLE) -> String {
    let mut text = [0; 40];
    let mut length = 0;
    // SAFETY: the handle is open, and each buffer is as long as the call says.
    unsafe {
        let mut screen = mem::zeroed();
        assert_ne!(GetConsoleScreenBufferInfo(console, &mut screen), 0);
        let start = COORD {
            X: 0,
            Y: screen.dwCursorPosition.Y,
        };
        let read = ReadConsoleOutputCharacterW(
            console,
            text.as_mut_ptr(),
            text.len() as u32,
            start,
            &mut length,
        );
        assert_ne!(read, 0);
    }
    String::from_utf16_lossy(&text[..length as usize])
        .trim_end()
        .to_owned()
}

/// The probe replaces the console and the standard output of its process, so it runs in a child.
#[test]
fn a_console_erases_the_row_and_keeps_its_own_output_mode() {
    let (_, module) = module_path!().split_once("::").unwrap();
    let output = Command::new(env::current_exe().unwrap())
        .args([
            "--exact",
            &format!("{module}::console_output_probe"),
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
fn console_output_probe() {
    if env::var_os(PROBE_ENV).is_none() {
        return;
    }
    // SAFETY: the calls take no pointer. The process gets a console of its own.
    let own_console = unsafe {
        FreeConsole();
        AllocConsole()
    };
    assert_ne!(own_console, 0);
    let output = OpenOptions::new()
        .read(true)
        .write(true)
        .open("CONOUT$")
        .unwrap();
    let console = output.as_raw_handle();
    // SAFETY: the handle stays open until the end of the test.
    assert_ne!(unsafe { SetStdHandle(STD_OUTPUT_HANDLE, console) }, 0);
    let system = SystemTerminal::default();
    for flags in [TEXT_ONLY, TEXT_ONLY | ENABLE_VIRTUAL_TERMINAL_PROCESSING] {
        // SAFETY: the handle is open.
        assert_ne!(unsafe { SetConsoleMode(console, flags) }, 0);
        assert_eq!(Screen::stdout(), Screen::Rows);
        assert_eq!(mode(console), flags, "the first question for {flags:#x}");
        system.stdout(&SafeText::from(fixed!("\nold progress row")));
        assert_eq!(row(console), "old progress row");
        system.stdout(&SafeText::from(fixed!("\r\x1b[2Knew")));
        assert_eq!(row(console), "new", "{flags:#x}");
        assert_eq!(mode(console), flags, "the write for {flags:#x}");
    }
    // SAFETY: the handle is open.
    assert_ne!(unsafe { SetConsoleMode(console, TEXT_ONLY) }, 0);
    let write = AnsiOutput::enable(&output).unwrap();
    assert_ne!(mode(console), TEXT_ONLY);
    super::close();
    assert_eq!(mode(console), TEXT_ONLY, "the end during a write");
    mem::forget(write);
    process::exit(CHECKED);
}
