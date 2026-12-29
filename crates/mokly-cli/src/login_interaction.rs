//! Browser opening and silent terminal input for sign-in.

use std::future::Future;
use std::io::{self, BufRead, IsTerminal, Read};
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use crossterm::event::{self, Event, KeyCode, KeyEvent, KeyEventKind, KeyModifiers};
#[cfg(unix)]
use mokly_cli::connect::settings::{HostName, SystemHostName};
use mokly_cli::redaction::{Message, Redactor, SafeText};
use mokly_login::{Error, Interaction, Result};
use mokly_model::fixed;
use url::Url;
#[cfg(windows)]
use windows_sys::Win32::System::WindowsProgramming::GetComputerNameW;
#[cfg(windows)]
use windows_sys::Win32::UI::Shell::ShellExecuteW;
#[cfg(windows)]
use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

use crate::raw_mode::RawMode;
#[cfg(unix)]
use crate::serve_controls::browser_command;
use crate::stop_signals::StopSignals;
use crate::terminal::{self, Terminal};

const CODE_LIMIT: usize = 8 * 1024;
const BROWSER_OPEN_GRACE: Duration = Duration::from_secs(1);
/// The longest wait of a stop for a blocked error output.
const REPORT_LIMIT: Duration = Duration::from_secs(1);

#[cfg_attr(test, unimock::unimock(api = BrowserOpenerMock))]
/// Start the browser opener and report its exit result.
pub(super) trait BrowserOpener: Send + Sync {
    fn open<'a>(&self, url: &'a Url) -> Pin<Box<dyn Future<Output = bool> + Send + 'a>>;
}

pub(super) struct SystemBrowser;

impl BrowserOpener for SystemBrowser {
    fn open<'a>(&self, url: &'a Url) -> Pin<Box<dyn Future<Output = bool> + Send + 'a>> {
        Box::pin(open_browser(url))
    }
}

pub(super) struct LoginInteraction<'a> {
    pub(super) terminal: &'a Arc<dyn Terminal>,
    pub(super) redactor: &'a Redactor,
    pub(super) opener: &'a dyn BrowserOpener,
    /// The failure that a stop signal prints from the code prompt on.
    pub(super) cancelled: SafeText,
}

#[async_trait]
impl Interaction for LoginInteraction<'_> {
    async fn open_browser(&self, url: &Url) -> bool {
        let mut opener = self.opener.open(url);
        let result = tokio::time::timeout(BROWSER_OPEN_GRACE, &mut opener).await;
        if !matches!(result, Ok(false)) {
            self.terminal.stdout(
                &fixed!(
                    "Waiting for browser approval. To paste a code, rerun with --no-browser.\n"
                )
                .into(),
            );
        }
        match result {
            Ok(opened) => opened,
            Err(_) => opener.await,
        }
    }

    async fn paste_code(&self, url: &Url) -> Result<String> {
        let raw = io::stdin().is_terminal().then(|| self.raw()).transpose()?;
        self.terminal.stdout(
            &self.redactor.redact(
                &Message::new()
                    .fixed(fixed!("Open this address in your browser:\n"))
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

impl LoginInteraction<'_> {
    /// Turn on raw mode with a stop signal that restores the terminal. From then on,
    /// a signal ends the command on its own task, also when sign-in is blocked in a
    /// write to the terminal or in the credential store.
    fn raw(&self) -> Result<RawMode> {
        let Ok(mut signals) = StopSignals::register() else {
            return Err(Error::Input);
        };
        let Ok(raw) = RawMode::enable(self.terminal.clone()) else {
            return Err(Error::Input);
        };
        let restore = raw.restore();
        let terminal = self.terminal.clone();
        let cancelled = self.cancelled.clone();
        tokio::spawn(async move {
            if signals.recv().await.is_some() {
                restore.run();
                let report = tokio::task::spawn_blocking(move || terminal.stderr(&cancelled));
                let _ = tokio::time::timeout(REPORT_LIMIT, report).await;
                terminal::exit(1);
            }
        });
        Ok(raw)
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
        KeyCode::Enter => {
            let result = finish_code(code);
            code.clear();
            return result;
        }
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
    let mut input = io::stdin().lock();
    loop {
        let mut code = String::new();
        if (&mut input)
            .take((CODE_LIMIT + 2) as u64)
            .read_line(&mut code)
            .is_err()
        {
            return Err(Error::Input);
        }
        if let Some(result) = finish_code(&code) {
            return result;
        }
        if !code.ends_with('\n') {
            return Err(Error::Input);
        }
    }
}

fn finish_code(code: &str) -> Option<Result<String>> {
    let code = code.trim();
    if code.is_empty() {
        return None;
    }
    if code.len() > CODE_LIMIT {
        return Some(Err(Error::Input));
    }
    Some(Ok(code.to_owned()))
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

#[cfg(test)]
#[path = "_tests_/login_interaction_tests.rs"]
mod tests;
