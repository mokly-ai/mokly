//! A screen that moves between two commits, with the files that both commits hold.

use mokly_compare::comparison_types::ComparisonResult;
use mokly_model::evidence::RuleStatus;

use super::engine_support::{Fixture, entry};

/// The base commit holds the screen `old` with the body `before`, and every file. The working
/// tree holds only the files.
pub fn base(files: &[(&str, &str)], before: &str) -> Fixture {
    let screen = format!("---\ntitle: Screen\n---\n{before}");
    let fixture = Fixture::new(&[&[("specs/old.screen.html", screen.as_str())], files].concat());
    fixture.remove("specs/old.screen.html");
    fixture
}

/// Move the screen `old` to `new`, and give it the body `after`.
pub fn moved(files: &[(&str, &str)], before: &str, after: &str) -> ComparisonResult {
    relocated(&base(files, before), "", after)
}

/// Move the screen, and let its front matter declare the move.
pub fn declared(files: &[(&str, &str)], before: &str, after: &str) -> ComparisonResult {
    relocated(&base(files, before), "movedFrom: old\n", after)
}

/// Give the working tree the screen `new` with the body `after`.
pub fn relocated(fixture: &Fixture, declaration: &str, after: &str) -> ComparisonResult {
    fixture.edit(
        "specs/new.screen.html",
        &format!("---\ntitle: Screen\n{declaration}---\n{after}"),
    );
    fixture.compare().unwrap()
}

pub fn frame(path: &str) -> String {
    format!("<iframe src=\"../../{path}\"></iframe>")
}

/// The stylesheet and the selector of each rule that matches in a view.
pub fn matched(result: &ComparisonResult) -> Vec<(&str, &str)> {
    entry(result, "new").views[0]
        .rules
        .iter()
        .filter(|rule| rule.status != RuleStatus::Excluded)
        .map(|rule| (rule.stylesheet.as_str(), rule.selector.as_str()))
        .collect()
}

#[track_caller]
pub fn assert_pure_move(result: &ComparisonResult, case: &str) {
    assert_eq!(result.counts.moved, 1, "{case}");
    assert!(result.snapshot.removed_entries.is_empty(), "{case}");
    assert!(entry(result, "new").reasons.is_empty(), "{case}");
}

#[track_caller]
pub fn assert_no_move(result: &ComparisonResult, case: &str) {
    assert_eq!(result.counts.moved, 0, "{case}");
    assert_eq!(result.snapshot.removed_entries.len(), 1, "{case}");
    assert!(entry(result, "new").previous_path.is_none(), "{case}");
}
