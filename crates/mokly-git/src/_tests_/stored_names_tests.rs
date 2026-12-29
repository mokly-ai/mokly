//! A stored name is the entry that a case-insensitive host opens.

use super::select;

#[test]
fn select_takes_the_same_name_first_and_then_the_only_similar_name() {
    for (part, names, stored) in [
        ("Skin.css", vec!["other.css", "skin.css"], Some("skin.css")),
        ("Skin.css", vec!["skin.css", "Skin.css"], Some("Skin.css")),
        (
            "CAF\u{c9}",
            vec!["cafe\u{301}", "cafe"],
            Some("cafe\u{301}"),
        ),
        ("SKIN.css", vec!["skin.css", "Skin.css"], None),
        ("Skin.css", vec!["other.css"], None),
    ] {
        assert_eq!(
            select(part, names.iter().map(ToString::to_string)).as_deref(),
            stored,
            "{part} in {names:?}"
        );
    }
}
