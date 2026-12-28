//! The input mode of the Windows console: its flags for echo, line input, and
//! processed input, and each other flag.

use std::fs::{File, OpenOptions};
use std::io;
use std::os::windows::io::AsRawHandle;

use windows_sys::Win32::System::Console::{GetConsoleMode, SetConsoleMode};

/// Every flag of the input mode of the console of this process.
#[derive(Clone, Copy)]
pub(super) struct ConsoleInputMode(u32);

impl ConsoleInputMode {
    /// Read the flags that are on now.
    pub(super) fn read() -> io::Result<Self> {
        let console = console()?;
        let mut flags = 0;
        // SAFETY: the handle stays open for the call, and `flags` is a valid place for the result.
        if unsafe { GetConsoleMode(console.as_raw_handle(), &mut flags) } == 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(Self(flags))
    }

    /// Give the console exactly these flags.
    pub(super) fn restore(self) -> io::Result<()> {
        let console = console()?;
        // SAFETY: the handle stays open for the call.
        if unsafe { SetConsoleMode(console.as_raw_handle(), self.0) } == 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(())
    }
}

/// The input of the console, also when standard input is not the console.
fn console() -> io::Result<File> {
    OpenOptions::new().read(true).write(true).open("CONIN$")
}
