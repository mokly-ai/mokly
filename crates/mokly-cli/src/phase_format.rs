//! Pure progress frame and phase line formatting.

use mokly_cli::output::Style;
use mokly_cli::redaction::{Message, Redactor, SafeText};
use mokly_cli::static_build::Phase;
use mokly_compare::comparison_steps::Step;

/// The shared one-shot phase labels. Their words are fixed, and the base ref
/// of a comparison is input.
pub(super) fn phase_label(phase: &Phase) -> Message {
    match phase {
        Phase::Configuration => "Loading configuration".into(),
        Phase::Rendering => "Rendering catalogue".into(),
        Phase::Comparing(base) => Message::new().fixed("Comparing with ").input(base),
        Phase::Writing => "Writing static output".into(),
        Phase::PreparingUpload => "Preparing upload".into(),
        Phase::Uploading => "Uploading catalogue".into(),
    }
}

/// Format one bounded terminal progress frame: the glyph and the label are
/// one message, redacted once, then bounded after the erase sequence.
pub(super) fn frame(style: &Style, label: Message, index: usize, redactor: &Redactor) -> SafeText {
    let frames = if style.ascii {
        &["|", "/", "-", "\\"][..]
    } else {
        &["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"][..]
    };
    let line = Message::new()
        .fixed("  ")
        .fixed(frames[index % frames.len()])
        .fixed(" ")
        .append(label);
    SafeText::from("\r\x1b[2K") + &redactor.redact(&line).bounded(style.columns)
}

/// Join a phase label and the words of its current comparison step.
pub(super) fn stepped(label: &Message, step: Option<Step>) -> Message {
    let Some(step) = step else {
        return label.clone();
    };
    let words = match step {
        Step::Reading => "reading base catalogue",
        Step::Extracting => "extracting base sources",
        Step::Installing => "installing base dependencies",
        Step::Rendering => "rendering base catalogue",
        Step::Comparing => "finding changes",
    };
    label.clone().fixed(" · ").fixed(words)
}

/// Format one bounded successful phase or command line.
pub(super) fn success(style: &Style, text: Message, redactor: &Redactor) -> SafeText {
    let glyph = match (style.ascii, style.color) {
        (true, true) => "\x1b[32m+\x1b[0m",
        (true, false) => "+",
        (false, true) => "\x1b[32m✔\x1b[0m",
        (false, false) => "✔",
    };
    let line = Message::new()
        .fixed("  ")
        .fixed(glyph)
        .fixed(" ")
        .append(text);
    redactor.redact(&line).bounded(style.columns) + &SafeText::from("\n")
}
