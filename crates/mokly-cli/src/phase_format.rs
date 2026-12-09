//! Pure progress frame and phase line formatting.

use mokly_cli::output::Style;
use mokly_cli::redaction::{Message, Redactor, SafeText};
use mokly_cli::static_build::Phase;
use mokly_compare::comparison_steps::Step;
use mokly_model::fixed;

/// The shared one-shot phase labels. Their words are fixed, and the base ref
/// of a comparison is input.
pub(super) fn phase_label(phase: &Phase) -> Message {
    match phase {
        Phase::Configuration => fixed!("Loading configuration").into(),
        Phase::Rendering => fixed!("Rendering catalogue").into(),
        Phase::Comparing(base) => Message::new().fixed(fixed!("Comparing with ")).input(base),
        Phase::Writing => fixed!("Writing static output").into(),
        Phase::PreparingUpload => fixed!("Preparing upload").into(),
        Phase::Uploading => fixed!("Uploading catalogue").into(),
    }
}

/// Format one bounded terminal progress frame: the glyph and the label are
/// one message, redacted once, then bounded after the erase sequence.
pub(super) fn frame(style: &Style, label: Message, index: usize, redactor: &Redactor) -> SafeText {
    let frames = if style.ascii {
        &[fixed!("|"), fixed!("/"), fixed!("-"), fixed!("\\")][..]
    } else {
        &[
            fixed!("⠋"),
            fixed!("⠙"),
            fixed!("⠹"),
            fixed!("⠸"),
            fixed!("⠼"),
            fixed!("⠴"),
            fixed!("⠦"),
            fixed!("⠧"),
            fixed!("⠇"),
            fixed!("⠏"),
        ][..]
    };
    let line = Message::new()
        .fixed(fixed!("  "))
        .fixed(frames[index % frames.len()])
        .fixed(fixed!(" "))
        .append(label);
    SafeText::from(fixed!("\r\x1b[2K")) + &redactor.redact(&line).bounded(style.columns)
}

/// Join a phase label and the words of its current comparison step.
pub(super) fn stepped(label: &Message, step: Option<Step>) -> Message {
    let Some(step) = step else {
        return label.clone();
    };
    let words = match step {
        Step::Reading => fixed!("reading base catalogue"),
        Step::Extracting => fixed!("extracting base sources"),
        Step::Installing => fixed!("installing base dependencies"),
        Step::Rendering => fixed!("rendering base catalogue"),
        Step::Comparing => fixed!("finding changes"),
    };
    label.clone().fixed(fixed!(" · ")).fixed(words)
}

/// Format one bounded successful phase or command line.
pub(super) fn success(style: &Style, text: Message, redactor: &Redactor) -> SafeText {
    let glyph = match (style.ascii, style.color) {
        (true, true) => fixed!("\x1b[32m+\x1b[0m"),
        (true, false) => fixed!("+"),
        (false, true) => fixed!("\x1b[32m✔\x1b[0m"),
        (false, false) => fixed!("✔"),
    };
    let line = Message::new()
        .fixed(fixed!("  "))
        .fixed(glyph)
        .fixed(fixed!(" "))
        .append(text);
    redactor.redact(&line).bounded(style.columns) + &SafeText::from(fixed!("\n"))
}
