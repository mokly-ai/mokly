//! Conservative token changes retain their definition or unresolved reader selector.

use crate::parsed_cache::{MemoryParsedCss, ParsedCssCache};

use super::{matching, proofs, readers, tree};

const DEFINITIONS: [&str; 2] = [":root{--x:red}", ":root{--x:blue}"];

#[test]
fn global_readers_are_unresolved_with_the_reader_selector() {
    let tree = tree();
    let trees = [None, Some(&tree)];
    let readers = readers(trees, &["body{color:var(--x)}"]);
    assert_eq!(
        proofs(matching(DEFINITIONS, trees, &readers)),
        [("body".into(), true, vec![])]
    );
}

#[test]
fn opaque_rules_and_conditions_keep_the_definition_only_for_reached_names() {
    let tree = tree();
    let trees = [None, Some(&tree)];
    let aliases = ":root{--alias:var(--x)}";
    for source in [
        "@keyframes spin { from { color:var(--alias) } }",
        "@property --alias { syntax:\"<color>\";inherits:true;initial-value:red }",
        "@container style(--alias: red) { .other{color:blue} }",
    ] {
        let readers = readers(trees, &[aliases, source]);
        assert_eq!(
            proofs(matching(DEFINITIONS, trees, &readers)),
            [(":root".into(), true, vec![])],
            "{source}"
        );
        assert_eq!(
            proofs(matching(
                [":root{--unused:red}", ":root{--unused:blue}"],
                trees,
                &readers
            )),
            [],
            "{source}"
        );
    }
}

#[test]
fn changing_a_token_in_keyframes_keeps_the_at_rule_unresolved() {
    let tree = tree();
    let trees = [None, Some(&tree)];
    let readers = readers(trees, &[]);
    assert_eq!(
        proofs(matching(
            [
                "@keyframes spin { from { --x:red } }",
                "@keyframes spin { from { --x:blue } }",
            ],
            trees,
            &readers
        )),
        [("@keyframes spin".into(), true, vec![])]
    );
}

#[test]
fn an_unreadable_var_name_or_unparseable_source_keeps_the_definition() {
    let tree = tree();
    let trees = [None, Some(&tree)];
    let escaped = readers(trees, &[r".missing{color:var(--\78)}"]);
    let mut unreadable_sheet = readers(trees, &[]);
    let cache = MemoryParsedCss::new(4096);
    unreadable_sheet.add_sheet(cache.parse(b".rule { /*"));
    let mut malformed = tree.clone();
    malformed.elements[4]
        .attributes
        .insert("style".into(), "color:var(var(--x))".into());
    let malformed_trees = [None, Some(&malformed)];
    let malformed_readers = readers(malformed_trees, &[]);
    for (trees, readers) in [
        (trees, escaped),
        (trees, unreadable_sheet),
        (malformed_trees, malformed_readers),
    ] {
        assert_eq!(
            proofs(matching(DEFINITIONS, trees, &readers)),
            [(":root".into(), true, vec![])]
        );
    }
}

#[test]
fn shadow_and_unparseable_definition_selectors_keep_their_own_evidence() {
    let tree = tree();
    let trees = [None, Some(&tree)];
    let readers = readers(trees, &[]);
    for selector in [
        ":host",
        "::part(label)",
        "::slotted(span)",
        ".other:unknown",
    ] {
        let before = format!("{selector}{{--x:red}}");
        let after = format!("{selector}{{--x:blue}}");
        assert_eq!(
            proofs(matching([&before, &after], trees, &readers)),
            [(selector.into(), true, vec![])]
        );
    }
}

#[test]
fn a_mixed_rule_change_keeps_the_conservative_custom_property_behavior() {
    let tree = tree();
    let trees = [None, Some(&tree)];
    let readers = readers(trees, &[]);
    for (selector, unresolved) in [(".control", true), (".missing", false)] {
        let before = format!("{selector}{{--x:red;color:red}}");
        let after = format!("{selector}{{--x:blue;color:blue}}");
        let expected: Vec<_> = unresolved
            .then_some((selector.into(), true, vec![]))
            .into_iter()
            .collect();
        assert_eq!(
            proofs(matching([&before, &after], trees, &readers)),
            expected
        );
    }
}

#[test]
fn a_read_that_the_scan_cannot_name_keeps_the_definition() {
    let mut tree = tree();
    for value in [
        "color:var(ident(\"--x\"))",
        "color:var({--x})",
        "color:var(1px,attr(data-color type(<color>)))",
        "color:if(supports(color:var()): green; else: var(--x))",
    ] {
        tree.elements[4]
            .attributes
            .insert("style".into(), value.into());
        let trees = [None, Some(&tree)];
        assert_eq!(
            proofs(matching(DEFINITIONS, trees, &readers(trees, &[]))),
            [(":root".into(), true, vec![])],
            "{value}"
        );
    }
}
