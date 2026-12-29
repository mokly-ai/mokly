//! Composed names follow the conversion that macOS Git applies.

use super::compose;

#[test]
fn compose_joins_letters_and_marks_and_keeps_every_other_character() {
    for (path, composed) in [
        ("generated/skin.css", None),
        ("Caf\u{e9}/skin.css", None),
        ("Cafe\u{301}/te\u{301}.css", Some("Caf\u{e9}/t\u{e9}.css")),
        ("\u{1112}\u{1161}\u{11ab}.css", Some("\u{d55c}.css")),
        ("a\u{323}\u{302}.css", Some("\u{1ead}.css")),
        ("a\u{302}\u{323}.css", Some("\u{e2}\u{323}.css")),
        ("\u{212b}e\u{301}.css", Some("\u{212b}\u{e9}.css")),
        ("\u{fb1d}.css", None),
    ] {
        assert_eq!(compose(path).as_deref(), composed, "{path:?}");
    }
}
