//! Cross-platform key events execute each shortcut only on a press, and the
//! browser warning keeps its words for any secret.

use std::io;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use crossterm::event::{KeyCode, KeyEvent, KeyEventKind, KeyModifiers};
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::{Redactor, SafeText};
use mokly_model::fixed;
use tokio::sync::watch;
use unimock::{MockFn, Unimock, matching};

use super::{Controls, Input, KeyboardInputMock, Shortcut, browser_warning, shortcut};
use crate::serve_rebuild;
use crate::terminal::TerminalMock;

fn reader_stops_without_stopping_serve(closed: bool) {
    let reads = Arc::new(AtomicUsize::new(0));
    let observed = reads.clone();
    let input = Unimock::new(
        KeyboardInputMock::read
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                if observed.fetch_add(1, Ordering::SeqCst) > 0 {
                    return Ok(Input::Key(KeyEvent::new(
                        KeyCode::Char('q'),
                        KeyModifiers::NONE,
                    )));
                }
                if closed {
                    Ok(Input::Closed)
                } else {
                    Err(io::ErrorKind::BrokenPipe.into())
                }
            })),
    );
    let (stop, stopped) = watch::channel(false);
    let (rebuild, _requests, _rebuilds) = serve_rebuild::queue();
    let controls = Controls {
        stop,
        rebuild,
        url: "http://127.0.0.1:4173".into(),
        layout: SafeText::default(),
        clears: true,
        style: Style {
            mode: Mode::Rich,
            color: false,
            ascii: false,
            columns: 80,
        },
        redactor: Arc::new(Redactor::default()),
        terminal: Arc::new(Unimock::new(())),
    };
    controls.read(&input);
    assert_eq!(reads.load(Ordering::SeqCst), 1, "input was retried");
    assert!(!*stopped.borrow(), "EOF must not stop Serve");
}

#[test]
fn stdin_eof_stops_the_reader_without_stopping_serve() {
    reader_stops_without_stopping_serve(true);
}

#[test]
fn stdin_error_stops_the_reader_without_stopping_serve() {
    reader_stops_without_stopping_serve(false);
}

#[test]
fn clear_prints_the_layout_again_and_clears_only_a_terminal_that_can() {
    for (clears, written) in [(true, "\x1b[2J\x1b[Hlayout"), (false, "layout")] {
        let keys = Arc::new(AtomicUsize::new(0));
        let input = Unimock::new(KeyboardInputMock::read.each_call(matching!()).answers_arc(
            Arc::new(move |_| {
                let key = ['c', 'q'][keys.fetch_add(1, Ordering::SeqCst)];
                Ok(Input::Key(KeyEvent::new(
                    KeyCode::Char(key),
                    KeyModifiers::NONE,
                )))
            }),
        ));
        let (stop, _) = watch::channel(false);
        let (rebuild, _requests, _rebuilds) = serve_rebuild::queue();
        let controls = Controls {
            stop,
            rebuild,
            url: "http://127.0.0.1:4173".into(),
            layout: SafeText::from(fixed!("layout")),
            clears,
            style: Style {
                mode: Mode::Rich,
                color: false,
                ascii: false,
                columns: 80,
            },
            redactor: Arc::new(Redactor::default()),
            terminal: Arc::new(Unimock::new(
                TerminalMock::stdout
                    .next_call(matching!(_))
                    .answers_arc(Arc::new(move |_, text| assert_eq!(*text, written))),
            )),
        };
        controls.read(&input);
    }
}

#[test]
fn releases_and_repeats_do_not_execute_shortcuts() {
    for (key, action) in [
        ('q', Shortcut::Close),
        ('c', Shortcut::Clear),
        ('o', Shortcut::Open),
        ('h', Shortcut::Help),
        ('r', Shortcut::Rebuild),
    ] {
        assert_eq!(
            shortcut(KeyEvent::new_with_kind(
                KeyCode::Char(key),
                KeyModifiers::NONE,
                KeyEventKind::Press
            )),
            Some(action)
        );
        for kind in [KeyEventKind::Release, KeyEventKind::Repeat] {
            assert_eq!(
                shortcut(KeyEvent::new_with_kind(
                    KeyCode::Char(key),
                    KeyModifiers::NONE,
                    kind
                )),
                None
            );
        }
    }
    assert_eq!(
        shortcut(KeyEvent::new(KeyCode::Char('c'), KeyModifiers::CONTROL)),
        Some(Shortcut::Close)
    );
    assert_eq!(
        shortcut(KeyEvent::new(KeyCode::Char('x'), KeyModifiers::NONE)),
        None
    );
}

#[test]
fn browser_warning_keeps_its_words_for_a_short_secret_and_redacts_the_error() {
    let redactor = Redactor::collect(&[], Some("e"));
    let error = io::Error::other("no browser here");
    let plain = Style {
        mode: Mode::Plain,
        color: false,
        ascii: false,
        columns: 80,
    };
    assert_eq!(
        browser_warning(&plain, &error, &redactor),
        "[mokly/warning] The browser could not open: no brows[redacted]r h[redacted]r[redacted]\n"
    );
    let rich = Style {
        mode: Mode::Rich,
        ..plain
    };
    assert_eq!(
        browser_warning(&rich, &error, &redactor),
        "  ! The browser could not open: no brows[redacted]r h[redacted]r[redacted]\n"
    );
}
