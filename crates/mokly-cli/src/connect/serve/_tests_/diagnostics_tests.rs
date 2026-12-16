//! Check the last serve error against the relayed terminal lines.

use std::sync::{Arc, Mutex};

use tokio::io::BufReader;

use crate::connect::lines::{Output, Reporter};
use crate::output::{Mode, Style};
use crate::redaction::{Redactor, SafeText};

use super::relay;

#[tokio::test(start_paused = true)]
async fn host_captures_only_the_last_redacted_serve_error_block() {
    let (reporter, output) = reporter();
    let bytes = b"plain before error\n[mokly/build-invalid] first\nold detail\n\
                  [mokly/config-invalid] second\r\n\
                  detail with host-secret\n[mokly/warning] warning\nplain after warning";
    let last = relay(&mut BufReader::with_capacity(8, &bytes[..]), &reporter).await;
    assert_eq!(
        last.as_deref(),
        Some("[mokly/config-invalid] second\ndetail with [redacted]")
    );
    assert_eq!(
        *output.0.lock().unwrap(),
        [
            "plain before error\n",
            "[mokly/build-invalid] first\n",
            "old detail\n",
            "[mokly/config-invalid] second\n",
            "detail with [redacted]\n",
            "[mokly/warning] warning\n",
            "plain after warning\n",
        ]
    );
}

#[tokio::test(start_paused = true)]
async fn host_bounds_the_serve_error_block_at_a_utf8_boundary() {
    let (reporter, output) = reporter();
    let prefix = "[mokly/build-invalid] ";
    let first = format!("{prefix}{}", "x".repeat(65_533 - prefix.len()));
    let input = format!("{first}\n€more\nz\n");
    let last = relay(&mut BufReader::new(input.as_bytes()), &reporter).await;
    assert_eq!(last, Some(format!("{first}\n")));
    assert_eq!(
        std::mem::take(&mut *output.0.lock().unwrap()),
        [format!("{first}\n"), "€more\n".to_owned(), "z\n".to_owned()]
    );
    let dropped = "x".repeat(65_536);
    let input = format!("{prefix}earlier error\n{prefix}{dropped}\nplain tail\n");
    let last = relay(&mut BufReader::new(input.as_bytes()), &reporter).await;
    assert_eq!(last, None);
    assert_eq!(
        *output.0.lock().unwrap(),
        [
            "[mokly/build-invalid] earlier error\n",
            "! A serve output line was too long to show.\n",
            "plain tail\n",
        ]
    );
}

#[derive(Default)]
struct Capture(Mutex<Vec<String>>);

impl Output for Capture {
    fn stdout(&self, text: &SafeText) {
        panic!("unexpected stdout: {text}");
    }

    fn stderr(&self, text: &SafeText) {
        self.0.lock().unwrap().push(text.to_string());
    }
}

fn reporter() -> (Reporter, Arc<Capture>) {
    let capture = Arc::new(Capture::default());
    let reporter = Reporter::new(
        capture.clone(),
        Style {
            mode: Mode::Plain,
            color: false,
            ascii: false,
            columns: 80,
        },
        Redactor::default().with_secret(Some("host-secret")),
    );
    (reporter, capture)
}
