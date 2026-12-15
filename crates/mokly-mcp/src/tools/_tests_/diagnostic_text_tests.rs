//! The diagnostic text limit when the omission count gains digits.

use super::bounded;

#[test]
fn the_diagnostic_limit_includes_the_omission_mark() {
    for (input_length, kept, mark) in [
        (8_000, 8_000, ""),
        (8_001, 7_979, " … 22 more characters"),
        (8_078, 7_979, " … 99 more characters"),
        (8_079, 7_978, " … 101 more characters"),
    ] {
        let text = "é".repeat(input_length);
        let shown = bounded(&text);
        assert_eq!(shown.chars().count(), 8_000, "input length {input_length}");
        let prefix = shown.strip_suffix(mark);
        assert_eq!(
            prefix.map(|text| text.chars().count()),
            Some(kept),
            "input length {input_length} with mark {mark:?}"
        );
        assert!(
            shown.starts_with(&"é".repeat(kept)),
            "input length {input_length}"
        );
    }
}
