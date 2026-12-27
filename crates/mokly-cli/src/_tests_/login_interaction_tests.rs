//! The sign-in prompt appears while a foreground browser opener still runs.

use std::future::poll_fn;
use std::pin::pin;
use std::sync::Arc;
use std::task::Poll;
use std::time::Duration;

use mokly_cli::redaction::{Redactor, SafeText};
use mokly_login::Interaction;
use mokly_model::fixed;
use tokio::sync::{Notify, mpsc};
use unimock::{MockFn, Unimock, matching};
use url::Url;

use crate::terminal::{Terminal, TerminalMock};

use super::{BrowserOpenerMock, LoginInteraction};

#[tokio::test(start_paused = true)]
async fn a_running_browser_opener_prints_the_wait_line_after_one_second() {
    let failed = Arc::new(Notify::new());
    let exit = failed.clone();
    let opener = Unimock::new(
        BrowserOpenerMock::open
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                let exit = exit.clone();
                Box::pin(async move {
                    exit.notified().await;
                    false
                })
            }))
            .once(),
    );
    let (send, mut lines) = mpsc::unbounded_channel();
    let terminal: Arc<dyn Terminal> = Arc::new(Unimock::new(
        TerminalMock::stdout
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, line| {
                send.send(line.to_string()).unwrap()
            }))
            .once(),
    ));
    let interaction = LoginInteraction {
        terminal: &terminal,
        redactor: &Redactor::default(),
        opener: &opener,
        cancelled: SafeText::from(fixed!("")),
    };
    let url = Url::parse("https://example.test/authorize").unwrap();
    let mut opened = pin!(interaction.open_browser(&url));
    assert!(
        poll_fn(|cx| Poll::Ready(opened.as_mut().poll(cx)))
            .await
            .is_pending()
    );
    tokio::time::advance(Duration::from_millis(999)).await;
    assert!(
        poll_fn(|cx| Poll::Ready(opened.as_mut().poll(cx)))
            .await
            .is_pending()
    );
    assert!(lines.try_recv().is_err());
    tokio::time::advance(Duration::from_millis(1)).await;
    assert!(
        poll_fn(|cx| Poll::Ready(opened.as_mut().poll(cx)))
            .await
            .is_pending()
    );
    assert_eq!(
        lines.try_recv().unwrap(),
        "Waiting for browser approval. To paste a code, rerun with --no-browser.\n",
    );

    failed.notify_one();
    assert!(!opened.await);
}
