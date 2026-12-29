//! The one writer of the progress row, the line that a terminal redraws in place.
//!
//! A terminal can change its width during a command, and an erase clears one row
//! only. So each write reads the width first and keeps its line on one row.

use mokly_cli::redaction::SafeText;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;

use crate::terminal::Terminal;

/// Erase the row that holds the cursor.
const ERASE: Fixed = fixed!("\x1b[2K");
/// Erase from the cursor to the end of the screen.
const ERASE_BELOW: Fixed = fixed!("\x1b[J");

/// Replace the row with `line`, and leave the cursor after it. `columns` is the
/// width for a terminal that gives none.
pub(super) fn replace(terminal: &dyn Terminal, columns: usize, line: &SafeText) {
    let columns = terminal.columns().unwrap_or(columns);
    terminal.stdout(&(cleared() + &line.on_one_row(columns)));
}

/// Erase the row, and leave the cursor at its start.
pub(super) fn erase(terminal: &dyn Terminal) {
    terminal.stdout(&cleared());
}

fn cleared() -> SafeText {
    let mut row = SafeText::from(fixed!("\r"));
    row.push_fixed(ERASE);
    row
}

/// Write `text` of redraw mode over the open row, whose terminal had `open`
/// columns. A text that ends with a carriage return leaves its row open, so it is
/// cut to one row. Return the width of the terminal when the row is open.
///
/// The cursor of an open row stands at its start. A terminal that got narrower
/// can wrap that row, so the rest of it stands below the cursor.
pub(super) fn redraw(
    terminal: &dyn Terminal,
    columns: usize,
    open: Option<usize>,
    text: &SafeText,
) -> Option<usize> {
    let now = terminal.columns();
    let columns = now.unwrap_or(columns);
    let mut row = SafeText::default();
    if let Some(before) = open {
        row.push_fixed(ERASE);
        if now.is_some_and(|now| now < before) {
            row.push_fixed(ERASE_BELOW);
        }
    }
    let line = text.strip_suffix("\r");
    match &line {
        Some(line) => {
            row.push(&line.on_one_row(columns));
            row.push_fixed(fixed!("\r"));
        }
        None => row.push(text),
    }
    terminal.stdout(&row);
    line.map(|_| columns)
}

/// End the open row of redraw mode, whose terminal had `open` columns, so that a
/// text on stderr starts below it.
pub(super) fn close(terminal: &dyn Terminal, open: usize) {
    let mut end = SafeText::from(fixed!("\n"));
    if terminal.columns().is_some_and(|now| now < open) {
        end.push_fixed(ERASE_BELOW);
    }
    terminal.stdout(&end);
}
