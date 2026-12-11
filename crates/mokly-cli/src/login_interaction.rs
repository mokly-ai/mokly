//! Browser opening and silent terminal input for sign-in.

use std::io::{self, BufRead, IsTerminal, Read};
use std::time::Duration;

use async_trait::async_trait;
use crossterm::event::{self, Event, KeyCode, KeyEvent, KeyEventKind, KeyModifiers};
use crossterm::terminal;
#[cfg(unix)]
use mokly_cli::connect::settings::{HostName, SystemHostName};
use mokly_cli::fixed;
use mokly_cli::redaction::{Message, Redactor};
use mokly_login::{Error, Interaction, Result};
use url::Url;
#[cfg(windows)]
use windows_sys::Win32::System::WindowsProgramming::GetComputerNameW;
#[cfg(windows)]
use windows_sys::Win32::UI::Shell::ShellExecuteW;
#[cfg(windows)]
use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

#[cfg(unix)]
use crate::serve_controls::browser_command;
use crate::terminal::Terminal;

const CODE_LIMIT: usize = 8 * 1024;

pub(super) struct LoginInteraction<'a> {
    pub(super) terminal: &'a dyn Terminal,
    pub(super) redactor: &'a Redactor,
}

#[async_trait]
impl Interaction for LoginInteraction<'_> {
    fn is_terminal(&self) -> bool {
        io::stdin().is_terminal()
    }

    async fn open_browser(&self, url: &Url) -> bool {
        open_browser(url).await
    }

    async fn paste_code(&self, url: &Url, fallback: bool) -> Result<String> {
        let raw = self
            .is_terminal()
            .then(|| RawInput::enable(self.terminal))
            .transpose()?;
        self.terminal.stdout(
            &self.redactor.redact(
                &Message::new()
                    .fixed(if fallback {
                        fixed!("If the browser does not open, visit this address:\n")
                    } else {
                        fixed!("Open this address in your browser:\n")
                    })
                    .input(url)
                    .fixed(fixed!("\nPaste the code and press Enter.\n")),
            ),
        );
        if let Some(_mode) = raw {
            read_keys().await
        } else {
            match tokio::task::spawn_blocking(read_pipe).await {
                Ok(result) => result,
                Err(_) => Err(Error::Input),
            }
        }
    }
}

struct RawInput<'a>(&'a dyn Terminal);

impl<'a> RawInput<'a> {
    fn enable(terminal: &'a dyn Terminal) -> Result<Self> {
        if terminal::enable_raw_mode().is_err() {
            return Err(Error::Input);
        }
        terminal.raw_mode(true);
        Ok(Self(terminal))
    }
}

impl Drop for RawInput<'_> {
    fn drop(&mut self) {
        let _ = terminal::disable_raw_mode();
        self.0.raw_mode(false);
    }
}

async fn read_keys() -> Result<String> {
    let mut code = String::new();
    loop {
        let Ok(ready) = event::poll(Duration::ZERO) else {
            return Err(Error::Input);
        };
        if !ready {
            tokio::time::sleep(Duration::from_millis(25)).await;
            continue;
        }
        match event::read() {
            Ok(Event::Key(key)) if key.kind != KeyEventKind::Release => {
                if let Some(result) = read_key(key, &mut code) {
                    return result;
                }
            }
            Ok(Event::Paste(pasted)) => code.push_str(pasted.trim()),
            Ok(_) => {}
            Err(_) => return Err(Error::Input),
        }
        if code.len() > CODE_LIMIT {
            return Err(Error::Input);
        }
    }
}

fn read_key(key: KeyEvent, code: &mut String) -> Option<Result<String>> {
    let control = key.modifiers.contains(KeyModifiers::CONTROL);
    match key.code {
        KeyCode::Enter => return Some(finish_code(code)),
        KeyCode::Esc => return Some(Err(Error::Cancelled)),
        KeyCode::Char('c' | 'd') if control => return Some(Err(Error::Cancelled)),
        KeyCode::Char('u') if control => code.clear(),
        KeyCode::Backspace => {
            code.pop();
        }
        KeyCode::Char(character) if !control && !character.is_control() => code.push(character),
        _ => {}
    }
    None
}

fn read_pipe() -> Result<String> {
    let mut code = String::new();
    if io::stdin()
        .lock()
        .take((CODE_LIMIT + 2) as u64)
        .read_line(&mut code)
        .is_err()
    {
        return Err(Error::Input);
    }
    finish_code(&code)
}

fn finish_code(code: &str) -> Result<String> {
    let code = code.trim();
    if code.is_empty() || code.len() > CODE_LIMIT {
        return Err(Error::Input);
    }
    Ok(code.to_owned())
}

#[cfg(unix)]
async fn open_browser(url: &Url) -> bool {
    let Ok(mut command) = browser_command(url.as_str()) else {
        return false;
    };
    command
        .env_remove("MOKLY_TOKEN")
        .env_remove("MOKLY_CONNECT_CODE");
    tokio::process::Command::from(command)
        .status()
        .await
        .is_ok_and(|status| status.success())
}

#[cfg(windows)]
async fn open_browser(url: &Url) -> bool {
    let address: Vec<_> = url.as_str().encode_utf16().chain([0]).collect();
    // SAFETY: address is NUL-terminated and stays alive until the call returns.
    let result = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            std::ptr::null(),
            address.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };
    result as usize > 32
}

#[cfg(unix)]
pub(super) fn host_name() -> Option<String> {
    SystemHostName.read()
}

#[cfg(windows)]
pub(super) fn host_name() -> Option<String> {
    let mut name = [0; 256];
    let mut length = name.len() as u32;
    // SAFETY: name has length writable UTF-16 code units and length is initialized.
    let read = unsafe { GetComputerNameW(name.as_mut_ptr(), &mut length) };
    (read != 0).then(|| String::from_utf16_lossy(&name[..length as usize]))
}
