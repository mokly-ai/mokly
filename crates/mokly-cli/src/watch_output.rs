//! Watch event formatting keeps authored paths bounded and plain output silent.

use std::path::Path;
use std::time::Duration;

use mokly_catalogue::config::relative;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_watch::event::{Action, Batch};

use crate::computed_values::ClockTime;
use crate::output::{Mode, Style};
use crate::redaction::{Message, Redactor, SafeText};
use crate::serve_output::{columns, duration};

/// The indent of the diagnostics under a failed watch line.
const DIAGNOSTIC_INDENT: Fixed = fixed!("            ");

/// One resolved Git change, without creating a new catalogue warning attempt.
pub fn git_refresh(
    style: &Style,
    reference: &str,
    time: ClockTime,
    redactor: &Redactor,
) -> SafeText {
    if style.mode == Mode::Plain {
        return SafeText::default();
    }
    let glyph = if style.ascii {
        fixed!("G")
    } else {
        fixed!("⟲")
    };
    let message = Message::new()
        .fixed(fixed!("  "))
        .computed(time)
        .fixed(fixed!("  "))
        .fixed(glyph)
        .fixed(fixed!(" "))
        .input(reference)
        .fixed(fixed!(" moved  comparing again"));
    redactor.redact(&message).bounded(style.columns) + &SafeText::from(fixed!("\n"))
}

/// One settled watch event with an injected clock time for deterministic tests.
pub fn line(
    style: &Style,
    batch: &Batch,
    repository: &Path,
    time: ClockTime,
    elapsed: Duration,
    success: bool,
    redactor: &Redactor,
) -> SafeText {
    if style.mode == Mode::Plain {
        return SafeText::default();
    }
    let (unicode, ascii, word) = match batch.action.unwrap_or(Action::Rebuild) {
        Action::Reload => (fixed!("⟳"), fixed!("L"), fixed!("reloaded")),
        Action::Rebuild => (fixed!("↻"), fixed!("R"), fixed!("rebuilt")),
        Action::Config => (fixed!("↺"), fixed!("C"), fixed!("config reloaded")),
    };
    let glyph = if !success {
        if style.ascii {
            fixed!("x")
        } else {
            fixed!("✖")
        }
    } else if style.ascii {
        ascii
    } else {
        unicode
    };
    let mut label = Message::new()
        .fixed(fixed!("  "))
        .computed(time)
        .fixed(fixed!("  "))
        .fixed(glyph)
        .fixed(fixed!(" "));
    for (index, path) in batch.events.keys().take(3).enumerate() {
        if index > 0 {
            label = label.fixed(fixed!(", "));
        }
        label = label.input(relative(path, repository));
    }
    if batch.events.is_empty() {
        label = label.fixed(fixed!("manual rebuild"));
    }
    if batch.events.len() > 3 {
        label = label
            .fixed(fixed!(", +"))
            .computed(batch.events.len() - 3)
            .fixed(fixed!(" more"));
    }
    let text = if success {
        let label = redactor.redact(&label.fixed(fixed!("  ")).fixed(word));
        columns(&label, &duration(elapsed), style.columns)
    } else {
        redactor.redact(&label).bounded(style.columns)
    };
    text + &SafeText::from(fixed!("\n"))
}

/// Warnings precede the watched failure line and indented diagnostics.
pub fn failure(
    style: &Style,
    batch: &Batch,
    repository: &Path,
    time: ClockTime,
    warnings: &SafeText,
    diagnostics: &SafeText,
    redactor: &Redactor,
) -> SafeText {
    if style.mode == Mode::Plain {
        return warnings.clone() + diagnostics;
    }
    let mut output = warnings.clone();
    output.push(&line(
        style,
        batch,
        repository,
        time,
        Duration::ZERO,
        false,
        redactor,
    ));
    for diagnostic in diagnostics.split_lines() {
        let row = SafeText::from(DIAGNOSTIC_INDENT) + &diagnostic;
        output.push(&row.bounded(style.columns));
        output.push_fixed(fixed!("\n"));
    }
    let mut served = SafeText::from(DIAGNOSTIC_INDENT);
    served.push_fixed(fixed!("The last good catalogue is still being served."));
    output.push(&served.bounded(style.columns));
    output.push_fixed(fixed!("\n"));
    output
}

#[cfg(test)]
#[path = "_tests_/watch_output_tests.rs"]
mod watch_output_tests;
