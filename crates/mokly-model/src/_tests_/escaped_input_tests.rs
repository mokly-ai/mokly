//! Each escape form prints a value with the bytes of the helper or the format
//! that escaped it before, and keeps the raw value for a reader that hides
//! secrets.

use super::{Escape, EscapedInput};

#[test]
fn each_form_prints_the_bytes_of_its_former_helper() {
    let value = "a\"b\\c\nd\re\tf\u{8}g\u{c}h\u{1}i\u{7f}j\u{85}k é[mokly-x] 'l\u{301}";
    let cases = [
        (
            Escape::Controls,
            "a\"b\\c\\u000ad\\u000de\\u0009f\\u0008g\\u000ch\\u0001i\\u007fj\\u0085k é[mokly-x] 'l\u{301}",
        ),
        (
            Escape::QuotesAndControls,
            "a\\\"b\\\\c\\u000ad\\u000de\\u0009f\\u0008g\\u000ch\\u0001i\\u007fj\\u0085k é[mokly-x] 'l\u{301}",
        ),
        (
            Escape::Json,
            "a\\\"b\\\\c\\nd\\re\\tf\\bg\\fh\\u0001i\\u007fj\\u0085k é[mokly-x] 'l\u{301}",
        ),
        (
            Escape::JsonValue,
            "a\\\"b\\\\c\\nd\\re\\tf\\bg\\fh\\u0001i\u{7f}j\u{85}k é[mokly-x] 'l\u{301}",
        ),
        (
            Escape::Debug,
            "a\\\"b\\\\c\\nd\\re\\tf\\u{8}g\\u{c}h\\u{1}i\\u{7f}j\\u{85}k é[mokly-x] 'l\\u{301}",
        ),
        (
            Escape::Attribute,
            "a&quot;b\\c d e f\\u0008g h\\u0001i\\u007fj k é[mokly-x] 'l\u{301}",
        ),
        (
            Escape::DollarQuoted,
            "a\"b\\\\c\\x0Ad\\x0De\\x09f\\x08g\\x0Ch\\x01i\\x7Fj\\xC2\\x85k é[mokly-x] \\'l\u{301}",
        ),
    ];
    for (escape, expected) in cases {
        let input = EscapedInput::new(value, escape);
        assert_eq!(input.printed(), expected, "{escape:?}");
        assert_eq!(input.value(), value, "{escape:?}");
    }
}
