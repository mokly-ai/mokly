//! Recognize the declared Mokly skill name inside the front matter.

use super::has_mokly_name;

#[test]
fn recognizes_only_supported_name_lines_between_delimiters() {
    let cases: &[(&str, &[u8], bool)] = &[
        ("plain", b"---\nname: mokly\n---\n", true),
        (
            "double quotes, CRLF and spaces",
            b"---\r\n  name:   \"mokly\"  \r\n---\r\n",
            true,
        ),
        ("single quotes", b"---\nname: 'mokly'\n---", true),
        (
            "unrelated front matter lines",
            b"---\nmetadata: [\nname: mokly\n---\n",
            true,
        ),
        ("no front matter", b"name: mokly\n", false),
        (
            "opening delimiter on line two",
            b"\n---\nname: mokly\n---\n",
            false,
        ),
        ("unclosed front matter", b"---\nname: mokly\n", false),
        ("name in the body", b"---\n---\nname: mokly\n---\n", false),
        ("foreign skill name", b"---\nname: other\n---\n", false),
        (
            "comment after the name",
            b"---\nname: mokly # comment\n---\n",
            false,
        ),
        ("invalid UTF-8", b"---\nname: mokly\n---\n\xff", false),
    ];
    for &(case, bytes, expected) in cases {
        assert_eq!(has_mokly_name(bytes), expected, "{case}");
    }
}
