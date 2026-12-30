//! Width truncation keeps complete ANSI sequences and Unicode columns.

use mokly_model::fixed;

use super::SafeText;

#[test]
fn truncation_preserves_complete_sequences_and_unicode_columns() {
    assert_eq!(SafeText::from(fixed!("abcdef")).bounded(4), "abc…");
    assert_eq!(SafeText::from(fixed!("界界界")).bounded(5), "界界…");
    assert_eq!(
        SafeText::from(fixed!("\x1b[31mabcdef\x1b[0m")).bounded(4),
        "\x1b[31mabc…\x1b[0m"
    );
    assert_eq!(SafeText::from(fixed!("abc\x1b[31")).bounded(80), "abc");
    assert_eq!(SafeText::from(fixed!("abcdef")).bounded(1), "…");
    assert_eq!(SafeText::from(fixed!("abc")).bounded(0), "abc");
}

#[test]
fn a_redrawn_row_counts_the_emoji_form_and_keeps_it_whole() {
    let hearts = SafeText::from(fixed!("\u{2764}\u{fe0f}\u{2764}\u{fe0f}\u{2764}\u{fe0f}"));
    assert_eq!(hearts.on_one_row(6), hearts);
    assert_eq!(hearts.on_one_row(5), "\u{2764}\u{fe0f}\u{2764}\u{fe0f}…");
    assert_eq!(hearts.on_one_row(4), "\u{2764}\u{fe0f}…");
    assert_eq!(hearts.bounded(3), hearts, "a durable line keeps its bytes");
}
