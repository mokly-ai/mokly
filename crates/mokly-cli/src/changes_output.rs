//! Changes presentation shares the shell's entry, move, and ignored-entry counts.

use std::time::Duration;

use mokly_compare::comparison_types::ComparisonCounts;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;

use crate::build::BuildChanges;
use crate::codes::Code;
use crate::computed_values::PhaseDuration;
use crate::output::{Mode, Style, warning_line};
use crate::redaction::{Message, Redactor, SafeText};

/// A historical source diagnostic keeps its terminal category.
#[derive(Clone, Debug)]
pub struct ChangeDiagnostic {
    /// Original configuration or build category.
    pub code: Code,
    /// Authored diagnostic text, without crate display wrappers. The message
    /// of a catalogue issue with location lines keeps its line feeds.
    pub message: Message,
}

/// Serve's ready line in rich output.
pub fn ready(style: &Style, counts: ComparisonCounts) -> SafeText {
    ready_timed(style, counts, None)
}

/// The ready line holds Mokly's words, the counts, and the elapsed time, so
/// it is built from fixed and computed text.
fn ready_timed(style: &Style, counts: ComparisonCounts, elapsed: Option<Duration>) -> SafeText {
    if style.mode == Mode::Plain && elapsed.is_none() {
        return SafeText::default();
    }
    let mut text = if style.mode == Mode::Plain {
        SafeText::from(fixed!("Changes ready"))
    } else {
        let mut heading = SafeText::from(fixed!("  "));
        heading.push_fixed(ready_glyph(style));
        heading.push_fixed(fixed!(" Changes ready"));
        heading
    };
    text.push_fixed(fixed!(" · "));
    text.push_computed(counts.changes);
    text.push_fixed(if counts.changes == 1 {
        fixed!(" change")
    } else {
        fixed!(" changes")
    });
    if counts.moved > 0 {
        text.push_fixed(fixed!(" · "));
        text.push_computed(counts.moved);
        text.push_fixed(fixed!(" moved"));
    }
    if counts.ignored_only > 0 {
        text.push_fixed(fixed!(" · "));
        text.push_computed(counts.ignored_only);
        text.push_fixed(fixed!(" ignored-only"));
    }
    if let Some(elapsed) = elapsed {
        text.push_fixed(fixed!(" ("));
        text.push_computed(PhaseDuration(elapsed));
        text.push_fixed(fixed!(")"));
    }
    let mut line = if style.mode == Mode::Plain {
        text
    } else {
        text.bounded(style.columns)
    };
    line.push_fixed(fixed!("\n"));
    line
}

/// Complete a comparison with the elapsed time that the one-shot phase owner
/// measured.
pub fn summary_with_duration(
    style: &Style,
    changes: &BuildChanges,
    redactor: &Redactor,
    elapsed: Option<Duration>,
) -> SafeText {
    match changes {
        BuildChanges::Disabled => SafeText::default(),
        BuildChanges::Unavailable { reason, .. } if style.mode == Mode::Rich => {
            warning_line(style, &unavailable(*reason, elapsed), redactor, true)
        }
        BuildChanges::Unavailable { reason, .. } => match elapsed {
            Some(elapsed) => {
                redactor.redact(&unavailable(*reason, Some(elapsed)).fixed(fixed!("\n")))
            }
            None => SafeText::default(),
        },
        BuildChanges::Ready(result) => {
            let mut output: SafeText = result
                .pairing
                .diagnostics
                .iter()
                .map(|diagnostic| {
                    let safe = redactor.redact(&Message::new().input(diagnostic));
                    let mut line = if style.mode == Mode::Plain {
                        safe
                    } else {
                        safe.bounded(style.columns)
                    };
                    line.push_fixed(fixed!("\n"));
                    line
                })
                .collect();
            output.push(&ready_timed(style, result.counts, elapsed));
            output
        }
    }
}

/// The Changes unavailable line: Mokly's reason and the elapsed time that
/// Mokly measured. It holds no input.
fn unavailable(reason: Fixed, elapsed: Option<Duration>) -> Message {
    let message = Message::new()
        .fixed(fixed!("Changes unavailable · "))
        .fixed(reason);
    match elapsed {
        Some(elapsed) => message
            .fixed(fixed!(" ("))
            .computed(PhaseDuration(elapsed))
            .fixed(fixed!(")")),
        None => message,
    }
}

/// Base diagnostics make Changes unavailable while the head catalogue remains usable.
pub fn diagnostics(style: &Style, changes: &BuildChanges, redactor: &Redactor) -> SafeText {
    let BuildChanges::Unavailable {
        base_commit,
        diagnostics,
        ..
    } = changes
    else {
        return SafeText::default();
    };
    let indent = if style.mode == Mode::Plain {
        fixed!("")
    } else {
        fixed!("  ")
    };
    diagnostics
        .iter()
        .flat_map(|diagnostic| {
            let text = Message::new()
                .fixed(fixed!("base "))
                .input(base_commit)
                .fixed(fixed!(": [mokly/"))
                .fixed(diagnostic.code.presentation().0)
                .fixed(fixed!("] "))
                .append(diagnostic.message.clone());
            redactor.redact(&text).split_line_feeds()
        })
        .map(|line| {
            let mut text = SafeText::from(indent);
            text.push(&line);
            text.push_fixed(fixed!("\n"));
            text
        })
        .collect()
}

/// The success glyph of the ready line, coloured when the style asks for
/// colour.
fn ready_glyph(style: &Style) -> Fixed {
    match (style.ascii, style.color) {
        (true, true) => fixed!("\x1b[32m+\x1b[0m"),
        (true, false) => fixed!("+"),
        (false, true) => fixed!("\x1b[32m✔\x1b[0m"),
        (false, false) => fixed!("✔"),
    }
}

#[cfg(test)]
#[path = "_tests_/changes_output_tests.rs"]
mod changes_output_tests;
