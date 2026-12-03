//! Changes presentation shares the shell's entry, move, and ignored-entry counts.

use mokly_catalogue::diagnostic;
use mokly_compare::comparison_types::ComparisonCounts;

use crate::build::BuildChanges;
use crate::build_output::has_location_lines;
use crate::codes::Code;
use crate::output::{Mode, Style, bounded, warning_line};
use crate::redaction::Redactor;

/// A historical source diagnostic keeps its terminal category.
#[derive(Clone, Debug)]
pub struct ChangeDiagnostic {
    /// Original configuration or build category.
    pub code: Code,
    /// Authored diagnostic text, without crate display wrappers.
    pub message: String,
    /// Original catalogue code, when the diagnostic came from a catalogue issue.
    pub catalogue_code: Option<diagnostic::Code>,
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
        BuildChanges::Unavailable { reason, .. } if style.mode == Mode::Rich => warning_line(
            style,
            &format!(
                "Changes unavailable · {}{}",
                redactor.safe(reason),
                suffix(elapsed)
            ),
            true,
        ),
        BuildChanges::Unavailable { reason, .. } => elapsed.map_or_else(String::new, |elapsed| {
            format!(
                "Changes unavailable · {} ({elapsed})\n",
                redactor.safe(reason)
            )
        }),
        BuildChanges::Ready(result) => {
            let mut output = String::new();
            for diagnostic in &result.pairing.diagnostics {
                let safe = redactor.safe(diagnostic);
                output.push_str(&if style.mode == Mode::Plain {
                    safe
                } else {
                    bounded(&safe, style.columns)
                });
                output.push('\n');
            }
            output + &ready_timed(style, result.counts, elapsed)
        }
    }
}

/// Base diagnostics make Changes unavailable while the head catalogue remains usable.
pub fn diagnostics(style: &Style, changes: &BuildChanges, redactor: &Redactor) -> String {
    match changes {
        BuildChanges::Unavailable {
            base_commit,
            diagnostics,
            ..
        } => diagnostics
            .iter()
            .map(|diagnostic| {
                let text = format!(
                    "base {base_commit}: [mokly/{}] {}",
                    diagnostic.code.presentation().0,
                    diagnostic.message
                );
                let text = if diagnostic.catalogue_code.is_some_and(has_location_lines) {
                    redactor.safe_lines(&text)
                } else {
                    redactor.safe(&text)
                };
                let indent = if style.mode == Mode::Plain { "" } else { "  " };
                text.split('\n')
                    .map(|line| format!("{indent}{line}\n"))
                    .collect::<String>()
            })
            .collect(),
        _ => String::new(),
    }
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
