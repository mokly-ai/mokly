//! Token definitions and reader selectors have separate scope and proof.

use mokly_model::review_affected::ReviewSide::{After, Before};

use crate::attribution;

use super::{matching, proofs, readers, tree};

#[test]
fn global_definitions_keep_reader_proof_and_the_original_rule_identity() {
    let tree = tree();
    let trees = [Some(&tree), Some(&tree)];
    let readers = readers(trees, &[".control:focus-visible{outline-color:var(--x)}"]);
    for selector in [":root", "html", "body", "*"] {
        let before = format!("{selector}{{--x:red;color:black}}");
        let after = format!("{selector}{{--x:blue;color:black}}");
        let matched = matching([&before, &after], trees, &readers);
        let rules = attribution::observe("tokens.css", &matched, trees[0], trees[1]);
        assert_eq!(rules.len(), 1, "{selector}");
        assert_eq!(&*rules[0].stylesheet, "tokens.css");
        assert_eq!(
            *rules[0].identity,
            (
                Some((vec![selector.into()], "--x:red;color:black".into())),
                Some((vec![selector.into()], "--x:blue;color:black".into())),
            )
        );
        assert_eq!(
            proofs(matched),
            [(
                ".control:focus-visible".into(),
                false,
                vec![(Before, 3), (After, 3)]
            )]
        );
    }
}

#[test]
fn a_token_definition_with_no_match_excludes_even_a_matching_reader() {
    let tree = tree();
    let trees = [None, Some(&tree)];
    let readers = readers(trees, &[".control{color:var(--x)}"]);
    assert_eq!(
        proofs(matching(
            [".missing{--x:red}", ".missing{--x:blue}"],
            trees,
            &readers
        )),
        []
    );
}

#[test]
fn an_added_or_removed_custom_declaration_traces_only_the_changed_name() {
    let tree = tree();
    let trees = [None, Some(&tree)];
    let readers = readers(
        trees,
        &[".control{color:var(--used)}.other{color:var(--same)}"],
    );
    for [before, after] in [
        [":root{--same:red}", ":root{--used:red;--same:red}"],
        [":root{--used:red}", ""],
    ] {
        assert_eq!(
            proofs(matching([before, after], trees, &readers)),
            [(".control".into(), false, vec![(After, 3)])]
        );
    }
}

#[test]
fn alias_cycles_propagate_but_only_non_custom_declarations_are_readers() {
    let tree = tree();
    let trees = [None, Some(&tree)];
    let aliases = ":root{--b:var(--x);--c:var(--b);--x:var(--c)}";
    let values =
        r#".control{color:VaR(--missing, var(/* fallback */ --c))}.other{content:"var(--x)"}"#;
    let definitions = [":root{--x:red}", ":root{--x:blue}"];
    assert_eq!(
        proofs(matching(definitions, trees, &readers(trees, &[aliases]))),
        []
    );
    assert_eq!(
        proofs(matching(
            definitions,
            trees,
            &readers(trees, &[aliases, values])
        )),
        [(".control".into(), false, vec![(After, 3)])]
    );
}

#[test]
fn a_style_attribute_keeps_only_the_element_that_reads_the_name() {
    let mut tree = tree();
    tree.elements[2]
        .attributes
        .insert("style".into(), "--alias:var(--x)".into());
    tree.elements[3]
        .attributes
        .insert("style".into(), "border-color:var(--alias)".into());
    tree.elements[4]
        .attributes
        .insert("style".into(), "color:var(--x)".into());
    tree.elements[4].ignored = true;
    let trees = [Some(&tree), None];
    let readers = readers(trees, &[]);
    assert_eq!(
        proofs(matching([":root{--x:red}", ""], trees, &readers)),
        [("[style]".into(), false, vec![(Before, 3)])]
    );
}

#[test]
fn nested_readers_match_with_their_parent_scope_and_skip_ignored_elements() {
    let mut left = tree();
    left.elements[3].ignored = true;
    let right = tree();
    let trees = [Some(&left), Some(&right)];
    let readers = readers(
        trees,
        &[".scope { & > .control { color:var(--x) } } .missing { & > .other { color:var(--x) } }"],
    );
    assert_eq!(
        proofs(matching(
            [":root{--x:red}", ":root{--x:blue}"],
            trees,
            &readers
        )),
        [("& > .control".into(), false, vec![(After, 3)])]
    );
}

#[test]
fn a_malformed_style_declaration_leaves_a_later_reader_available() {
    let mut tree = tree();
    let definitions = [":root{--x:red}", ":root{--x:blue}"];
    for (value, expected) in [
        ("color red", vec![]),
        (
            "color red;background:var(--x)",
            vec![("[style]".into(), false, vec![(After, 3)])],
        ),
    ] {
        tree.elements[3]
            .attributes
            .insert("style".into(), value.into());
        let trees = [None, Some(&tree)];
        assert_eq!(
            proofs(matching(definitions, trees, &readers(trees, &[]))),
            expected,
            "{value}"
        );
    }
}

#[test]
fn a_dropped_declaration_reads_no_token() {
    let mut tree = tree();
    let definitions = [":root{--x:red}", ":root{--x:blue}"];
    for value in [
        "color red var(--x)",
        "color red var()",
        "color:var()",
        "color:var(--x) var()",
        "--alias:var(--x) var();background:var(--alias)",
        "padding:var(--x 8px)",
        "@media print{color:var(--x)}",
        "color:var(--x) {}",
    ] {
        tree.elements[3]
            .attributes
            .insert("style".into(), value.into());
        let trees = [None, Some(&tree)];
        assert_eq!(
            proofs(matching(definitions, trees, &readers(trees, &[]))),
            [],
            "{value}"
        );
    }
}

#[test]
fn a_reader_after_a_block_or_in_a_fallback_keeps_the_element() {
    let mut tree = tree();
    let definitions = [":root{--x:red}", ":root{--x:blue}"];
    for value in [
        "@media print { color: red } color: var(--x)",
        "a{color:red} color:var(--x)",
        "} color:var(--x)",
        "} --alias:{var(--x)};color:var(--alias)",
        "color:if(supports(color:var()): green; else: var(--x))",
        "color:var(1px,var(--x))",
        "color:var(--x,var(--y z))",
    ] {
        tree.elements[3]
            .attributes
            .insert("style".into(), value.into());
        let trees = [None, Some(&tree)];
        assert_eq!(
            proofs(matching(definitions, trees, &readers(trees, &[]))),
            [("[style]".into(), false, vec![(After, 3)])],
            "{value}"
        );
    }
}
