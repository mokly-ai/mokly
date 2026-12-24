//! Compact state preserves exact selected instances and their original order.

use std::collections::{BTreeMap, BTreeSet};

use mokly_html::tree::{self, Node, Region, RegionKind};
use mokly_model::usage::ComponentInputOwner;

use crate::material::paired_ignores;
use crate::owned_styles;

use super::support::{compare, document, expected, hit, instance, memo, own_pages, record, slot};

#[test]
fn an_owned_token_keeps_the_declared_claim_when_another_style_reads_it() {
    let side = |color| {
        let mut reader = tree::element(
            "style",
            &[],
            vec![Node::Text(".hit:focus-visible{color:var(--tone)}".into())],
        );
        if let Node::Element(style) = &mut reader {
            style.style_owners = Some(vec!["different".into()]);
        }
        document(
            vec![instance("owner", "card", vec![hit()]), reader],
            &format!("black;--tone:{color}"),
            "owner",
        )
    };
    let changes = compare(&side("red"), &side("blue"), &BTreeMap::new());
    assert_eq!(changes.rules.len(), 1);
    let selectors = &changes.rules[0].selectors;
    assert_eq!(selectors.len(), 1);
    assert_eq!(selectors[0].selector, ".hit:focus-visible");
    assert!(!selectors[0].is_unresolved());
    assert_eq!(
        selectors[0].matches()[0].trusted_owner.as_deref(),
        Some("owner")
    );
    assert_eq!(
        changes.instances(&BTreeMap::new()),
        [("owner".into(), "card".into())]
    );
}

#[test]
fn an_unresolved_owned_token_reader_preserves_the_exact_instance_match() {
    let side = |color| {
        document(
            vec![
                instance("owner", "card", vec![tree::element("div", &[("class", "scope")], vec![hit()])]),
                tree::element("style", &[], vec![Node::Text(
                    ".scope { & .hit { color:var(--tone) } } body { & .hit { color:var(--tone) } }".into(),
                )]),
            ],
            &format!("black;--tone:{color}"),
            "owner",
        )
    };
    let changes = compare(&side("red"), &side("blue"), &BTreeMap::new());
    assert_eq!(
        changes.instances(&BTreeMap::new()),
        [("owner".into(), "card".into())]
    );
    let proofs: Vec<_> = changes.rules[0]
        .selectors
        .iter()
        .map(|selector| {
            (
                selector.selector.as_str(),
                selector.is_unresolved(),
                selector.matches().len(),
            )
        })
        .collect();
    assert_eq!(proofs, [("& .hit", false, 2), ("& .hit", true, 0)]);
}

#[test]
fn nested_owner_copies_preserve_both_proofs_in_pair_order_after_a_move() {
    let nodes = |path| {
        vec![instance(
            path,
            "z-outer",
            vec![instance(path, "a-inner", vec![hit(), hit()])],
        )]
    };
    let changes = compare(
        &document(nodes("old"), "red", "old"),
        &document(nodes("owner"), "blue", "owner"),
        &BTreeMap::from([("old".into(), "owner".into())]),
    );
    let proofs: Vec<_> = changes
        .instances(&BTreeMap::new())
        .into_iter()
        .map(record)
        .collect();
    assert_eq!(
        proofs,
        [expected("owner", "a-inner"), expected("owner", "z-outer")]
    );
}

#[test]
fn a_receivers_own_page_match_does_not_block_a_different_slot_supplier() {
    let nodes = || {
        vec![instance(
            "owner",
            "supplier",
            vec![instance(
                "other",
                "receiver",
                vec![slot(
                    "receiver",
                    ComponentInputOwner::Instance {
                        instance_key: "supplier".into(),
                    },
                    vec![hit()],
                )],
            )],
        )]
    };
    let changes = compare(
        &document(nodes(), "red", "owner"),
        &document(nodes(), "blue", "owner"),
        &BTreeMap::new(),
    );
    let identity = changes.rules[0].identity.clone();
    let pages = own_pages("other");
    assert_eq!(
        pages.get(&identity),
        Some(&BTreeSet::from(["other".into()]))
    );
    let proofs: Vec<_> = changes.instances(&pages).into_iter().map(record).collect();
    assert_eq!(proofs, [expected("owner", "supplier")]);
}

#[test]
fn another_components_own_page_match_blocks_the_outer_owner() {
    let nodes = || {
        vec![instance(
            "owner",
            "outer",
            vec![instance("other", "inner", vec![hit()])],
        )]
    };
    let before = document(nodes(), "red", "owner");
    let after = document(nodes(), "blue", "owner");
    let changes = compare(&before, &after, &BTreeMap::new());
    let identity = changes.rules[0].identity.clone();
    let pages = own_pages("other");
    assert_eq!(
        pages.get(&identity),
        Some(&BTreeSet::from(["other".into()]))
    );
    assert!(changes.instances(&pages).is_empty());
    let proofs: Vec<_> = compare(&before, &after, &BTreeMap::new())
        .instances(&BTreeMap::new())
        .into_iter()
        .map(record)
        .collect();
    assert_eq!(proofs, [expected("owner", "outer")]);
}

#[test]
fn a_blocked_chain_keeps_the_inner_owner_copy() {
    let nodes = || {
        vec![instance(
            "owner",
            "outer",
            vec![instance(
                "other",
                "middle",
                vec![instance("owner", "inner", vec![hit()])],
            )],
        )]
    };
    let changes = compare(
        &document(nodes(), "red", "owner"),
        &document(nodes(), "blue", "owner"),
        &BTreeMap::new(),
    );
    let identity = changes.rules[0].identity.clone();
    let pages = own_pages("other");
    assert_eq!(
        pages.get(&identity),
        Some(&BTreeSet::from(["other".into()]))
    );
    let proofs: Vec<_> = changes.instances(&pages).into_iter().map(record).collect();
    assert_eq!(proofs, [expected("owner", "inner")]);
}

#[test]
fn a_move_keeps_an_owned_change_that_only_a_renamed_ignore_region_shows() {
    let side = |id: &str, color| {
        let region = |id: &str, kind, children| Node::Region {
            region: Region {
                id: id.into(),
                kind,
            },
            children,
        };
        let ignore = RegionKind::Ignore {
            id: id.into(),
            material_key: None,
        };
        let root = RegionKind::Root {
            path: "owner".into(),
        };
        document(
            vec![region("r-0", root, vec![region(id, ignore, vec![hit()])])],
            color,
            "owner",
        )
    };
    for (id, changed) in [("clock", false), ("renamed", true)] {
        let sides = [side("clock", "red"), side(id, "blue")];
        let nodes = sides.each_ref().map(|side| side.tree.as_slice());
        let changes = owned_styles::compare_move(
            nodes,
            ["before.html", "after.html"],
            &BTreeMap::new(),
            &paired_ignores(nodes.map(Some)),
            &memo(),
        )
        .unwrap();
        assert_eq!(changes.changes_owner(Some("owner")), changed, "{id}");
    }
}
