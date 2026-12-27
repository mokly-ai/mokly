//! Plain listening bytes and bounded rich Serve header and URL panel.

use std::time::Duration;

use mokly_compare::comparison_types::ComparisonCounts;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use unicode_width::UnicodeWidthStr;

use crate::build::BuildSummary;
use crate::computed_values::{ServeDuration, ServeUrl};
use crate::output::{Mode, Style, warning_line};
use crate::redaction::{Message, Redactor, SafeText};
use crate::version::MoklyVersion;
use crate::{build_output, changes_output};

/// The shortcut actions of rich watched Serve, one line each.
const SHORTCUTS: [Fixed; 6] = [
    fixed!("  o  Open the catalogue"),
    fixed!("  r  Rebuild the catalogue"),
    fixed!("  c  Clear the terminal"),
    fixed!("  h  Show shortcuts"),
    fixed!("  q  Close Serve"),
    fixed!("  Ctrl+C  Close Serve"),
];

/// Render only the stable ready address and its requested watch mode.
pub fn ready(
    style: &Style,
    url: ServeUrl,
    config: &str,
    base: &str,
    watching: bool,
    interactive: bool,
    redactor: &Redactor,
) -> SafeText {
    let mut version = SafeText::default();
    version.push_computed(MoklyVersion);
    ReadyPanel {
        version,
        url,
        config,
        base,
        watching,
        interactive,
    }
    .render(style, redactor)
}

/// The ready output's inputs; tests render it with a fixed version.
pub(crate) struct ReadyPanel<'a> {
    /// Version in the rich header: the computed [`MoklyVersion`] outside
    /// tests.
    pub(crate) version: SafeText,
    /// Listening address.
    pub(crate) url: ServeUrl,
    /// Configuration path under the header.
    pub(crate) config: &'a str,
    /// Comparison base in the header.
    pub(crate) base: &'a str,
    /// Whether Serve watches sources and styles.
    pub(crate) watching: bool,
    /// Whether keyboard shortcuts are available.
    pub(crate) interactive: bool,
}

impl ReadyPanel<'_> {
    /// Render the plain listening line or the bounded rich panel.
    pub(crate) fn render(&self, style: &Style, redactor: &Redactor) -> SafeText {
        let Self {
            ref version,
            url,
            config,
            base,
            watching,
            interactive,
        } = *self;
        if style.mode == Mode::Plain {
            let mut line = SafeText::from(fixed!("Mokly listening at "));
            line.push_computed(url);
            line.push_fixed(if watching {
                fixed!(" (watching)\n")
            } else {
                fixed!("\n")
            });
            return line;
        }
        let width = style.columns.saturating_sub(8).clamp(1, 120);
        let mut address = SafeText::default();
        address.push_computed(url);
        let address = address.bounded(width);
        let count = UnicodeWidthStr::width(address.as_str());
        let (top_left, top_right, bottom_left, bottom_right, horizontal, vertical) = if style.ascii
        {
            (
                fixed!("+"),
                fixed!("+"),
                fixed!("+"),
                fixed!("+"),
                fixed!("-"),
                fixed!("|"),
            )
        } else {
            (
                fixed!("┌"),
                fixed!("┐"),
                fixed!("└"),
                fixed!("┘"),
                fixed!("─"),
                fixed!("│"),
            )
        };
        let mut header = SafeText::from(fixed!("  mokly "));
        header.push(version);
        let comparing = Message::new()
            .fixed(fixed!("comparing against "))
            .input(base);
        let mut top = SafeText::from(fixed!("  "));
        top.push_fixed(top_left);
        top.push_repeated(horizontal, count + 4);
        top.push_fixed(top_right);
        let mut middle = SafeText::from(fixed!("  "));
        middle.push_fixed(vertical);
        middle.push_fixed(fixed!("  "));
        middle.push(&address);
        middle.push_fixed(fixed!("  "));
        middle.push_fixed(vertical);
        let mut bottom = SafeText::from(fixed!("  "));
        bottom.push_fixed(bottom_left);
        bottom.push_repeated(horizontal, count + 4);
        bottom.push_fixed(bottom_right);
        let mut mode = SafeText::from(fixed!("  "));
        mode.push_fixed(if watching {
            fixed!("watching sources and styles")
        } else {
            fixed!("snapshot")
        });
        mode.push_fixed(if interactive {
            fixed!(" · press h for shortcuts")
        } else {
            fixed!("")
        });
        let lines = [
            columns(&header, &redactor.redact(&comparing), style.columns),
            redactor.redact(&Message::new().fixed(fixed!("  ")).input(config)),
            SafeText::default(),
            top,
            middle,
            bottom,
            mode,
        ];
        lines
            .into_iter()
            .enumerate()
            .map(|(index, line)| {
                let line = line.bounded(style.columns);
                let color = match index {
                    4 => fixed!("\x1b[1;36m"),
                    3 | 5 => fixed!("\x1b[36m"),
                    6 => fixed!("\x1b[2m"),
                    _ => fixed!(""),
                };
                if !style.color || color.as_str().is_empty() {
                    return line + &SafeText::from(fixed!("\n"));
                }
                let mut colored = SafeText::from(color);
                colored.push(&line);
                colored.push_fixed(fixed!("\x1b[0m\n"));
                colored
            })
            .collect()
    }
}

/// Exact shortcut actions for rich watched Serve.
pub fn shortcuts(style: &Style) -> SafeText {
    SHORTCUTS
        .iter()
        .map(|line| SafeText::from(*line).bounded(style.columns) + &SafeText::from(fixed!("\n")))
        .collect()
}

/// Completed preparation keeps elapsed time in its own right-aligned column.
pub fn catalogue(style: &Style, summary: &BuildSummary, elapsed: Duration) -> SafeText {
    if style.mode == Mode::Plain {
        return SafeText::default();
    }
    let full = Style {
        columns: usize::MAX,
        ..style.clone()
    };
    let line = columns(
        &build_output::catalogue_summary(&full, summary).trim_end(),
        &duration(elapsed),
        style.columns,
    );
    success_glyph(style, line) + &SafeText::from(fixed!("\n"))
}

/// Report accepted Changes counts with a separate elapsed-time column.
pub fn changes_ready(
    style: &Style,
    changes: usize,
    moved: usize,
    ignored: usize,
    elapsed: Duration,
) -> SafeText {
    if style.mode == Mode::Plain {
        return SafeText::default();
    }
    let full = Style {
        color: false,
        columns: usize::MAX,
        ..style.clone()
    };
    let summary = changes_output::ready(
        &full,
        ComparisonCounts {
            changes,
            moved,
            ignored_only: ignored,
        },
    );
    let line = columns(&summary.trim_end(), &duration(elapsed), style.columns);
    success_glyph(style, line) + &SafeText::from(fixed!("\n"))
}

/// Report the first line of a concrete unavailable reason using the selected rich
/// style. The error block before it holds the other lines.
pub fn changes_unavailable(style: &Style, reason: &Message, redactor: &Redactor) -> SafeText {
    if style.mode == Mode::Plain {
        return SafeText::default();
    }
    let message = Message::new()
        .fixed(fixed!("Changes unavailable · "))
        .append(reason.clone());
    let mut lines = warning_line(style, &message, redactor, false).split_line_feeds();
    lines.truncate(1);
    lines.push(SafeText::from(fixed!("\n")));
    lines.into_iter().collect()
}

/// Report one listener backoff period through either terminal mode.
pub fn accept_failure(style: &Style, reason: &str, redactor: &Redactor) -> SafeText {
    let message = Message::new()
        .fixed(fixed!("Serve cannot accept connections: "))
        .input(reason)
        .fixed(fixed!(". Retrying."));
    warning_line(style, &message, redactor, false)
}

/// Report recovery once a listener accepts a connection again.
pub fn accept_recovery(style: &Style, redactor: &Redactor) -> SafeText {
    let message = Message::from(fixed!("Serve can accept connections again."));
    warning_line(style, &message, redactor, false)
}

/// Join a left column and a right-aligned column within `width` columns.
pub(crate) fn columns(left: &SafeText, right: &SafeText, width: usize) -> SafeText {
    let right_width = UnicodeWidthStr::width(right.as_str());
    if width <= right_width + 3 {
        let mut line = left.clone();
        line.push_fixed(fixed!(" "));
        line.push(right);
        return line.bounded(width);
    }
    let mut line = left.bounded(width - right_width - 1);
    let gap = width.saturating_sub(UnicodeWidthStr::width(line.as_str()) + right_width);
    line.push_repeated(fixed!(" "), gap);
    line.push(right);
    line
}

/// The elapsed time of a right-aligned column.
pub(crate) fn duration(value: Duration) -> SafeText {
    let mut text = SafeText::default();
    text.push_computed(ServeDuration(value));
    text
}

/// Colour the leading success glyph after the layout bounded the plain line,
/// so the colour codes never count as columns.
fn success_glyph(style: &Style, line: SafeText) -> SafeText {
    let (prefix, colored) = if style.ascii {
        ("  +", fixed!("\x1b[32m+\x1b[0m"))
    } else {
        ("  ✔", fixed!("\x1b[32m✔\x1b[0m"))
    };
    match line.strip_prefix(prefix) {
        Some(rest) if style.color => {
            let mut text = SafeText::from(fixed!("  "));
            text.push_fixed(colored);
            text + &rest
        }
        _ => line,
    }
}

#[cfg(test)]
#[path = "_tests_/serve_output_tests.rs"]
mod serve_output_tests;
