//! Check that host diagnostics can queue while the terminal is blocked.

use std::sync::mpsc::{Receiver, Sender, TryRecvError, channel};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use mokly_cli::connect::lines::Output;
use mokly_cli::redaction::SafeText;
use mokly_model::fixed;

use crate::terminal::Terminal;

use super::TerminalOutput;

#[test]
fn host_stderr_returns_while_terminal_is_blocked() {
    let (entered, writing) = channel();
    let (release, released) = channel();
    let (output, written) = channel();
    let (terminal, drain) = TerminalOutput::start(Arc::new(BlockedTerminal {
        entered,
        released: Mutex::new(Some(released)),
        output,
    }))
    .unwrap();

    terminal.stderr(&fixed!("first\n").into());
    writing.recv().unwrap();
    terminal.stdout(&fixed!("second\n").into());
    terminal.stderr(&fixed!("third\n").into());
    assert_eq!(written.try_recv(), Err(TryRecvError::Empty));
    assert!(!drain.finish(Duration::ZERO));

    release.send(()).unwrap();
    assert_eq!(
        written.into_iter().collect::<Vec<_>>(),
        ["first\n", "second\n", "third\n"]
    );
}

struct BlockedTerminal {
    entered: Sender<()>,
    released: Mutex<Option<Receiver<()>>>,
    output: Sender<String>,
}

impl Terminal for BlockedTerminal {
    fn stdout(&self, text: &SafeText) {
        panic!("unexpected stdout: {text}");
    }

    fn stderr(&self, text: &SafeText) {
        assert_eq!(thread::current().name(), Some("mokly-host-stderr"));
        let released = self.released.lock().unwrap().take();
        if let Some(released) = released {
            self.entered.send(()).unwrap();
            if released.recv().is_err() {
                return;
            }
        }
        self.output.send(text.to_string()).unwrap();
    }

    fn raw_mode(&self, _: bool) {
        panic!("unexpected raw mode");
    }
}
