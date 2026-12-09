//! A failed accept of the local serve origin writes the listed warning, with
//! the error of the operating system as its only input.

use std::io;
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use tokio::net::TcpStream;
use tokio::sync::mpsc;

use crate::connect::lines::{Output, Reporter};
use crate::connect::serve::supervisor::ServeAddress;
use crate::connect::warnings::WarningSink;
use crate::output::{Mode, Style};
use crate::redaction::{Redactor, SafeText};

use super::{Connections, accept};

#[tokio::test(start_paused = true)]
async fn failed_accept_writes_the_listed_warning_and_redacts_only_its_reason() {
    let output = Arc::new(Recorded::default());
    let warnings = WarningSink::new(Arc::new(Reporter::new(
        output.clone(),
        Style {
            mode: Mode::Plain,
            color: false,
            ascii: false,
            columns: 80,
        },
        Redactor::default().with_secret(Some("e")),
    )));
    let (retried, mut retry) = mpsc::unbounded_channel();
    let connections = RefusedOnce {
        failure: Mutex::new(Some(io::Error::other("too many open files"))),
        retried,
    };
    tokio::select! {
        () = accept(Box::new(connections), ServeAddress::default(), warnings) => {}
        _ = retry.recv() => {}
    }
    assert_eq!(
        *output.0.lock().unwrap(),
        [
            "! Connect could not accept a local serve request: too many op[redacted]n fil[redacted]s.\n"
        ]
    );
}

/// Fail the first accept. Signal each later accept and keep it waiting, so the
/// test stops after the origin tried again.
struct RefusedOnce {
    failure: Mutex<Option<io::Error>>,
    retried: mpsc::UnboundedSender<()>,
}

#[async_trait]
impl Connections for RefusedOnce {
    async fn accept(&self) -> io::Result<TcpStream> {
        let failure = self.failure.lock().unwrap().take();
        if let Some(error) = failure {
            return Err(error);
        }
        self.retried.send(()).unwrap();
        std::future::pending().await
    }
}

#[derive(Default)]
struct Recorded(Mutex<Vec<String>>);

impl Output for Recorded {
    fn stdout(&self, text: &SafeText) {
        panic!("unexpected stdout: {text}");
    }

    fn stderr(&self, text: &SafeText) {
        self.0.lock().unwrap().push(text.to_string());
    }
}
