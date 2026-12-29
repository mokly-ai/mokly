//! One injected terminal writer preserves line starts while raw input is active.
//!
//! The writer accepts only [`SafeText`], so every line reached the redactor
//! or holds only Mokly's fixed and computed text.

use std::env;
#[cfg(windows)]
use std::fs::OpenOptions;
use std::io::{self, IsTerminal, Write};
#[cfg(windows)]
use std::os::windows::io::{AsRawHandle, RawHandle};
use std::sync::OnceLock;
use std::sync::atomic::{AtomicBool, Ordering};

use mokly_cli::redaction::SafeText;
use terminal_size::{Width, terminal_size_of};
#[cfg(windows)]
use windows_sys::Win32::Storage::FileSystem::{FILE_TYPE_CHAR, GetFileType};
#[cfg(windows)]
use windows_sys::Win32::System::Console::{
    ENABLE_PROCESSED_OUTPUT, ENABLE_VIRTUAL_TERMINAL_PROCESSING, GetConsoleMode,
};

/// The flags with which a Windows console acts on ANSI sequences.
#[cfg(windows)]
const ANSI: u32 = ENABLE_PROCESSED_OUTPUT | ENABLE_VIRTUAL_TERMINAL_PROCESSING;

#[cfg_attr(test, unimock::unimock(api = TerminalMock))]
pub(super) trait Terminal: Send + Sync {
    fn stdout(&self, text: &SafeText);
    /// A cache notice can wait for the terminal owner's startup handoff.
    fn cache_notice(&self, text: &SafeText) {
        self.stdout(text);
    }
    fn stderr(&self, text: &SafeText);
    fn raw_mode(&self, enabled: bool);
    /// The width that the terminal at stdout has now, or `None` when it gives none.
    fn columns(&self) -> Option<usize>;
}

pub(super) struct SystemTerminal {
    raw: AtomicBool,
    stdout: Screen,
    stderr: Screen,
    /// Whether `FORCE_COLOR` asks for colour also on a screen of full lines.
    forced_color: bool,
}

impl Default for SystemTerminal {
    fn default() -> Self {
        Self {
            raw: AtomicBool::default(),
            stdout: Screen::stdout(),
            stderr: Screen::stderr(),
            forced_color: env::var_os("FORCE_COLOR").is_some(),
        }
    }
}

impl SystemTerminal {
    /// The bytes of `text` for `screen`.
    fn bytes(&self, text: &SafeText, screen: Screen) -> String {
        let text = lines(text, self.raw.load(Ordering::SeqCst));
        if screen == Screen::FullLines {
            without_sequences(&text, self.forced_color)
        } else {
            text
        }
    }
}

impl Terminal for SystemTerminal {
    fn stdout(&self, text: &SafeText) {
        let mut stdout = io::stdout().lock();
        let _ = stdout
            .write_all(self.bytes(text, self.stdout).as_bytes())
            .and_then(|()| stdout.flush());
    }
    fn stderr(&self, text: &SafeText) {
        let mut stderr = io::stderr().lock();
        let _ = stderr.write_all(self.bytes(text, self.stderr).as_bytes());
    }
    fn raw_mode(&self, enabled: bool) {
        self.raw.store(enabled, Ordering::SeqCst);
    }
    fn columns(&self) -> Option<usize> {
        terminal_size_of(io::stdout())
            .map(|(Width(width), _)| usize::from(width))
            .filter(|width| *width > 0)
    }
}

/// What a standard stream of this process shows.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Screen {
    /// The stream is not a terminal.
    None,
    /// A Windows console that prints ANSI sequences as text, so it gets full lines.
    FullLines,
    /// A terminal that acts on ANSI sequences.
    Rows,
}

impl Screen {
    /// The screen that stdout had at the first call.
    pub(super) fn stdout() -> Self {
        static SCREEN: OnceLock<Screen> = OnceLock::new();
        *SCREEN.get_or_init(|| Self::of(&io::stdout()))
    }

    /// The screen that stderr had at the first call.
    pub(super) fn stderr() -> Self {
        static SCREEN: OnceLock<Screen> = OnceLock::new();
        *SCREEN.get_or_init(|| Self::of(&io::stderr()))
    }

    #[cfg(not(windows))]
    fn of(stream: &impl IsTerminal) -> Self {
        if stream.is_terminal() {
            Self::Rows
        } else {
            Self::None
        }
    }

    /// Read the output mode of the console, and never change it: the mode belongs to
    /// the console, so each process on it would see the change. A terminal without a
    /// console mode, such as the one of Git Bash, acts on ANSI sequences.
    #[cfg(windows)]
    fn of(stream: &(impl IsTerminal + AsRawHandle)) -> Self {
        let handle = stream.as_raw_handle();
        let (mode, terminal) = if stream.is_terminal() {
            (output_mode(handle), Self::Rows)
        } else {
            (write_only_mode(handle), Self::None)
        };
        match mode {
            Some(mode) if mode & ANSI != ANSI => Self::FullLines,
            _ => terminal,
        }
    }
}

#[cfg(windows)]
fn output_mode(console: RawHandle) -> Option<u32> {
    let mut mode = 0;
    // SAFETY: the caller keeps the handle open, and `mode` is a valid place for the result.
    (unsafe { GetConsoleMode(console, &mut mode) } != 0).then_some(mode)
}

/// The output mode behind a handle that can only write. A redirect to `CON` gives such
/// a handle, and it cannot read the mode, so the console of this process gives it. The
/// `NUL` device looks the same, and it shows nothing.
#[cfg(windows)]
fn write_only_mode(handle: RawHandle) -> Option<u32> {
    // SAFETY: the call only checks the handle, which the caller keeps open.
    if unsafe { GetFileType(handle) } != FILE_TYPE_CHAR {
        return None;
    }
    let console = OpenOptions::new().read(true).write(true).open("CONOUT$");
    output_mode(console.ok()?.as_raw_handle())
}

fn lines(text: &str, raw: bool) -> String {
    if raw {
        text.replace("\r\n", "\n").replace('\n', "\r\n")
    } else {
        text.into()
    }
}

/// Remove each ANSI CSI sequence, and keep the colour sequences when `color` is true.
fn without_sequences(text: &str, color: bool) -> String {
    let mut parts = text.split("\x1b[");
    let mut result = parts.next().unwrap_or_default().to_owned();
    for part in parts {
        let end = part.find(|character| matches!(character, '@'..='~'));
        let (sequence, rest) = part.split_at(end.map_or(part.len(), |end| end + 1));
        if color && sequence.ends_with('m') {
            result.push_str("\x1b[");
            result.push_str(sequence);
        }
        result.push_str(rest);
    }
    result
}

#[cfg(test)]
#[path = "_tests_/terminal_tests.rs"]
mod terminal_tests;
