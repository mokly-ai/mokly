//! The detail lines of a cause print as `str::lines` splits the text without
//! implementation tags, and each line keeps the text that the tag rule cuts
//! from it, so the redactor matches a secret that spans that text. A last line
//! that prints nothing joins the line before it.

use mokly_model::message_text::{MessagePart, MessageText};

use super::cause_lines;

fn raw(line: &MessageText) -> String {
    line.parts().iter().map(MessagePart::text).collect()
}

/// One cause, its nested cause, and each line that it gives, as the printed
/// text and the raw text of the line.
struct Case {
    name: &'static str,
    cause: &'static str,
    nested: Option<&'static str>,
    lines: &'static [(&'static str, &'static str)],
}

#[test]
fn each_line_prints_as_str_lines_and_keeps_the_tag_text_that_it_holds() {
    let cases = [
        Case {
            name: "a tag inside a line",
            cause: "load [mokly-x] to\nnext",
            nested: None,
            lines: &[("load to", "load [mokly-x] to"), ("next", "next")],
        },
        Case {
            name: "a tag before a line feed",
            cause: "a[mokly-x] \nb",
            nested: None,
            lines: &[("a", "a[mokly-x] "), ("b", "b")],
        },
        Case {
            name: "a tag after a line feed",
            cause: "a\n[mokly-x] b",
            nested: None,
            lines: &[("a", "a"), ("b", "[mokly-x] b")],
        },
        Case {
            name: "a tag at the end",
            cause: "x/to[mokly-z] ",
            nested: None,
            lines: &[("x/to", "x/to[mokly-z] ")],
        },
        Case {
            name: "a carriage return before a line feed",
            cause: "a\r\nb\r",
            nested: None,
            lines: &[("a", "a\r"), ("b\r", "b\r")],
        },
        Case {
            name: "an empty line",
            cause: "a\n\nb",
            nested: None,
            lines: &[("a", "a"), ("", ""), ("b", "b")],
        },
        Case {
            name: "the nested cause and the colon before it",
            cause: "outer: [mokly-y] inner",
            nested: Some("[mokly-y] inner"),
            lines: &[("outer", "outer")],
        },
        Case {
            name: "a tag on a last line of its own",
            cause: "a\n[mokly-x] ",
            nested: None,
            lines: &[("a", "a\n[mokly-x] ")],
        },
        Case {
            name: "only a tag",
            cause: "[mokly-x] ",
            nested: None,
            lines: &[],
        },
    ];
    for case in cases {
        let lines: Vec<(String, String)> = cause_lines(case.cause, case.nested)
            .iter()
            .map(|line| (line.joined(), raw(line)))
            .collect();
        let expected: Vec<(String, String)> = case
            .lines
            .iter()
            .map(|(printed, kept)| ((*printed).to_owned(), (*kept).to_owned()))
            .collect();
        assert_eq!(lines, expected, "{}", case.name);
    }
}
