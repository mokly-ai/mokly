//! Pure completion summaries of build and publish.

use std::fmt;
use std::time::Duration;

use mokly_cli::computed_values::PhaseDuration;
use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::{Computed, Message, Redactor, SafeText};
use mokly_model::fixed;
use mokly_publish::accounting::Receipt;
use mokly_publish::completion::{Completion, Outcome};

use crate::phase_format::success;

/// Format the build summary. The output directory is input.
pub(super) fn built(
    style: &Style,
    directory: Message,
    files: usize,
    elapsed: Duration,
    redactor: &Redactor,
) -> SafeText {
    let message = Message::new()
        .fixed(fixed!("Built Mokly to "))
        .append(directory);
    if style.mode == Mode::Plain {
        let line = message
            .fixed(fixed!(" ("))
            .computed(files)
            .fixed(fixed!(" files).\n"));
        return redactor.redact(&line);
    }
    let line = message
        .fixed(fixed!(" · "))
        .computed(files)
        .fixed(fixed!(" files ("))
        .computed(PhaseDuration(elapsed))
        .fixed(fixed!(")"));
    success(style, line, redactor)
}

/// Format the publish summary of one completed exchange.
pub(super) fn published(
    style: &Style,
    receipt: &Receipt,
    elapsed: Duration,
    redactor: &Redactor,
) -> SafeText {
    if style.mode == Mode::Plain {
        let mut line = SafeText::default();
        line.push_computed(PublishSummary::new(receipt));
        line.push_fixed(fixed!("\n"));
        return line;
    }
    let message = if receipt.completion.outcome == Outcome::AlreadyPublished {
        Message::from(fixed!("Mokly catalogue already published for this commit"))
    } else {
        Message::new()
            .fixed(fixed!("Published Mokly catalogue · "))
            .computed(receipt.uploaded)
            .fixed(if receipt.uploaded == 1 {
                fixed!(" file")
            } else {
                fixed!(" files")
            })
            .fixed(fixed!(" uploaded, "))
            .computed(receipt.unchanged)
            .fixed(fixed!(" unchanged"))
    };
    let line = message
        .fixed(fixed!(" ("))
        .computed(PhaseDuration(elapsed))
        .fixed(fixed!(")"));
    success(style, line, redactor)
}

/// The plain publish summary that mokly-publish writes for a receipt without
/// its viewer URL.
struct PublishSummary(Receipt);

impl PublishSummary {
    /// Keep the outcome and the two counts of the receipt, and leave out the
    /// viewer URL, which is its only text.
    fn new(receipt: &Receipt) -> Self {
        Self(Receipt {
            completion: Completion {
                outcome: receipt.completion.outcome.clone(),
                viewer_url: None,
            },
            uploaded: receipt.uploaded,
            unchanged: receipt.unchanged,
        })
    }
}

impl fmt::Display for PublishSummary {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.0.summary())
    }
}

/// The receipt holds only an outcome and two counts, because
/// [`PublishSummary::new`] leaves out the viewer URL. `Receipt::summary`
/// writes them with the fixed words of mokly-publish, so the text holds no
/// input.
impl Computed for PublishSummary {}
