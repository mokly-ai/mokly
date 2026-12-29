//! The output mode of a Windows console. The console acts on ANSI sequences only
//! in virtual terminal processing, a mode that belongs to the user's terminal and
//! that each process on the console shares. So Mokly turns it on for one write,
//! and a child process or the next command finds the mode from before.

use std::mem;
use std::os::windows::io::{AsRawHandle, RawHandle};
use std::sync::{Mutex, MutexGuard, PoisonError};

use windows_sys::Win32::System::Console::{
    ENABLE_PROCESSED_OUTPUT, ENABLE_VIRTUAL_TERMINAL_PROCESSING, GetConsoleMode, SetConsoleMode,
};

const ANSI: u32 = ENABLE_PROCESSED_OUTPUT | ENABLE_VIRTUAL_TERMINAL_PROCESSING;

/// Held for one ANSI write, because stdout and stderr often share one console.
static WRITE: Mutex<()> = Mutex::new(());
/// The console that a write changed, with its mode from before.
static CHANGED: Mutex<Option<Changed>> = Mutex::new(None);

struct Changed {
    /// The address of the console handle, which stays open until the process ends.
    console: usize,
    mode: u32,
}

/// The console acts on ANSI sequences until this guard drops.
pub(super) struct AnsiOutput(
    #[expect(dead_code, reason = "held until the drop")] MutexGuard<'static, ()>,
);

impl AnsiOutput {
    /// Return `None` when `output` is not a console, or when the console refuses.
    pub(super) fn enable(output: &impl AsRawHandle) -> Option<Self> {
        let write = lock(&WRITE);
        let mut changed = lock(&CHANGED);
        let console = output.as_raw_handle();
        let mode = read(console)?;
        if !set(console, mode | ANSI) {
            return None;
        }
        *changed = Some(Changed {
            console: console.addr(),
            mode,
        });
        Some(Self(write))
    }
}

impl Drop for AnsiOutput {
    fn drop(&mut self) {
        restore(&mut lock(&CHANGED));
    }
}

/// Whether `output` is a console that cannot act on ANSI sequences.
pub(super) fn refuses(output: &impl AsRawHandle) -> bool {
    read(output.as_raw_handle()).is_some() && AnsiOutput::enable(output).is_none()
}

/// Restore the console before the process ends, also while another thread writes.
/// No later write can change the mode, because this call keeps the lock.
pub(super) fn close() {
    let mut changed = lock(&CHANGED);
    restore(&mut changed);
    mem::forget(changed);
}

fn restore(changed: &mut Option<Changed>) {
    if let Some(Changed { console, mode }) = changed.take() {
        set(console as RawHandle, mode);
    }
}

fn read(console: RawHandle) -> Option<u32> {
    let mut mode = 0;
    // SAFETY: the call checks the handle, and `mode` is a valid place for the result.
    (unsafe { GetConsoleMode(console, &mut mode) } != 0).then_some(mode)
}

fn set(console: RawHandle, mode: u32) -> bool {
    // SAFETY: the call takes no pointer to memory of this process and checks the handle.
    unsafe { SetConsoleMode(console, mode) != 0 }
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
#[path = "_tests_/console_output_mode_tests.rs"]
mod console_output_mode_tests;
