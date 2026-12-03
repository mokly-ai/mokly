//! Lossless stylesheet storage admits only text that fits the remaining budget.

use super::StylesheetTexts;

#[test]
fn keeps_stylesheet_bytes_and_digest() {
    let mut texts = StylesheetTexts::new(384);
    texts.keep("styles/a.css", "p { color: red; }\n");

    assert_eq!(
        texts.text("styles/a.css").as_deref(),
        Some(b"p { color: red; }\n".as_slice())
    );
    assert_eq!(
        texts
            .get("styles/a.css")
            .map(|stylesheet| stylesheet.digest),
        Some("e3cb12cb52fed2918132bdd7428839eb305c5e27758619a90307a752e2a87b9c".into())
    );
}

#[test]
fn skips_a_stylesheet_over_the_remaining_limit_and_keeps_a_later_smaller_one() {
    let mut texts = StylesheetTexts::new(384);
    texts.keep("styles/first.css", "a{color:red}");
    texts.keep(
        "styles/large.css",
        "article[data-kind='example'] > .notice:focus-visible { \
         background: linear-gradient(90deg, #569bd2, #ba4c21); \
         border-radius: 12px 8px 24px 13px; \
         box-shadow: 3px 6px 11px rgb(24 58 102 / 45%); \
         font-family: Georgia, serif; }",
    );
    texts.keep("styles/smaller.css", "b{margin:0}");

    assert_eq!(
        texts.text("styles/smaller.css").as_deref(),
        Some(b"b{margin:0}".as_slice())
    );
    assert_eq!(
        texts.text("styles/first.css").as_deref(),
        Some(b"a{color:red}".as_slice())
    );
    assert!(texts.get("styles/large.css").is_none());
    assert_eq!(texts.text("styles/large.css"), None);
}
