//! Each escape form prints a value with the bytes of the helper that escaped
//! it before, and keeps the raw value for a reader that hides secrets.

use super::{Escape, EscapedInput};

#[test]
fn each_form_prints_the_bytes_of_its_former_helper() {
    let value = "a\"b\\c\nd\re\tf\u{8}g\u{c}h\u{1}i\u{7f}j\u{85}k é[mokly-x] ";
    let cases = [
        (
            Escape::Controls,
            "a\"b\\c\\u000ad\\u000de\\u0009f\\u0008g\\u000ch\\u0001i\\u007fj\\u0085k é[mokly-x] ",
        ),
        (
            Escape::QuotesAndControls,
            "a\\\"b\\\\c\\u000ad\\u000de\\u0009f\\u0008g\\u000ch\\u0001i\\u007fj\\u0085k é[mokly-x] ",
        ),
        (
            Escape::Json,
            "a\\\"b\\\\c\\nd\\re\\tf\\bg\\fh\\u0001i\\u007fj\\u0085k é[mokly-x] ",
        ),
    ];
    for (escape, expected) in cases {
        let input = EscapedInput::new(value, escape);
        assert_eq!(input.printed(), expected, "{escape:?}");
        assert_eq!(input.value(), value, "{escape:?}");
    }
}
