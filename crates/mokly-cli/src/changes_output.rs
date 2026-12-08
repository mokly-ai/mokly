//! Changes presentation shares the shell's entry, move, and ignored-entry counts.

use mokly_compare::comparison_types::ComparisonCounts;

use crate::build::BuildChanges;
use crate::codes::Code;
use crate::output::{Mode, Style, bounded, warning_line};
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
pub fn ready(style: &Style, counts: ComparisonCounts) -> String {
    ready_timed(style, counts, None)
}

fn ready_timed(style: &Style, counts: ComparisonCounts, elapsed: Option<&str>) -> String {
    if style.mode == Mode::Plain && elapsed.is_none() {
        return String::new();
    }
    let heading = if style.mode == Mode::Plain {
        "Changes ready".into()
    } else {
        format!(
            "  {} Changes ready",
            glyph(style, if style.ascii { "+" } else { "✔" }, 32)
        )
    };
    let mut parts = vec![
        heading,
        format!(
            "{} change{}",
            counts.changes,
            if counts.changes == 1 { "" } else { "s" }
        ),
    ];
    if counts.moved > 0 {
        parts.push(format!("{} moved", counts.moved));
    }
    if counts.ignored_only > 0 {
        parts.push(format!("{} ignored-only", counts.ignored_only));
    }
    let text = format!("{}{}", parts.join(" · "), suffix(elapsed));
    if style.mode == Mode::Plain {
        format!("{text}\n")
    } else {
        format!("{}\n", bounded(&text, style.columns))
    }
}

/// Success and move diagnostics are retained with the accepted comparison only.
pub fn summary(style: &Style, changes: &BuildChanges, redactor: &Redactor) -> String {
    summary_with_duration(style, changes, redactor, None)
}

/// Complete a comparison with the one-shot phase owner's formatted duration.
pub fn summary_with_duration(
    style: &Style,
    changes: &BuildChanges,
    redactor: &Redactor,
    elapsed: Option<&str>,
) -> String {
    match changes {
        BuildChanges::Disabled => String::new(),
        BuildChanges::Unavailable { reason, .. } if style.mode == Mode::Rich => {
            let message = unavailable(reason, elapsed, redactor);
            warning_line(style, &message, &Redactor::default(), true).to_string()
        }
        BuildChanges::Unavailable { reason, .. } => elapsed.map_or_else(String::new, |elapsed| {
            let line = unavailable(reason, Some(elapsed), redactor).fixed("\n");
            Redactor::default().redact(&line).to_string()
        }),
        BuildChanges::Ready(result) => {
            let mut output = String::new();
            for diagnostic in &result.pairing.diagnostics {
                let safe = redactor.redact(&Message::new().input(diagnostic));
                output.push_str(&if style.mode == Mode::Plain {
                    safe
                } else {
                    safe.bounded(style.columns)
                });
                output.push('\n');
            }
            output + &ready_timed(style, result.counts, elapsed)
        }
    }
}

/// The Changes unavailable line. The one-shot phase owner passes the elapsed
/// time as formatted text, which prints without redaction as on
/// `origin/main`. So the reason passes the redactor here, and the caller
/// writes the message with a redactor that holds no secret.
fn unavailable(reason: &str, elapsed: Option<&str>, redactor: &Redactor) -> Message {
    let reason = redactor.redact(&Message::new().input(reason));
    let message = Message::new().fixed("Changes unavailable · ").input(reason);
    match elapsed {
        Some(elapsed) => message.fixed(" (").input(elapsed).fixed(")"),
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
    let indent = if style.mode == Mode::Plain { "" } else { "  " };
    diagnostics
        .iter()
        .flat_map(|diagnostic| {
            let text = Message::new()
                .fixed("base ")
                .input(base_commit)
                .fixed(": [mokly/")
                .fixed(diagnostic.code.presentation().0)
                .fixed("] ")
                .append(diagnostic.message.clone());
            redactor.redact(&text).split_line_feeds()
        })
        .map(|line| {
            let mut text = SafeText::from(indent);
            text.push(&line);
            text.push_fixed("\n");
            text
        })
        .collect()
}

fn suffix(elapsed: Option<&str>) -> String {
    elapsed.map_or_else(String::new, |elapsed| format!(" ({elapsed})"))
}

fn glyph(style: &Style, text: &str, color: u8) -> String {
    if style.color {
        format!("\x1b[{color}m{text}\x1b[0m")
    } else {
        text.into()
    }
}

#[cfg(test)]
#[path = "_tests_/changes_output_tests.rs"]
mod changes_output_tests;
