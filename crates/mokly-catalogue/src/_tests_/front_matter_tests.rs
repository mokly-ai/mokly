//! Front matter names come from the root of one bounded YAML document.

use super::front_matter_name;

#[test]
fn front_matter_name_reads_only_an_unambiguous_top_level_string() {
    for (case, text, expected) in [
        ("plain", "---\nname: mokly\n---\n", Some("mokly")),
        (
            "quoted CRLF",
            "---\r\nname:   \"mokly\" # installed skill\r\n---\r\n",
            Some("mokly"),
        ),
        ("single quotes", "---\nname: 'mokly'\n---", Some("mokly")),
        (
            "top-level name",
            "---\nname: custom\nmetadata:\n  name: mokly\n---\n",
            Some("custom"),
        ),
        (
            "nested name only",
            "---\nmetadata:\n  name: mokly\n---\n",
            None,
        ),
        (
            "duplicate name",
            "---\nname: custom\nname: mokly\n---\n",
            None,
        ),
        ("non-string name", "---\nname: [mokly]\n---\n", None),
        (
            "malformed YAML",
            "---\nname: mokly\nmetadata: [\n---\n",
            None,
        ),
        ("no front matter", "name: mokly\n", None),
        (
            "opening delimiter on line two",
            "\n---\nname: mokly\n---\n",
            None,
        ),
        ("unclosed front matter", "---\nname: mokly\n", None),
        ("name in the body", "---\n---\nname: mokly\n---\n", None),
    ] {
        assert_eq!(front_matter_name(text).as_deref(), expected, "{case}");
    }
}
