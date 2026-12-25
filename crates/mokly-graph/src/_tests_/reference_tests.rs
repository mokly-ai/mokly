//! Iterative resource traversal preserves supplier identity and source encounter order.

use mokly_html::tree::{Node, Region, RegionKind, element};
use mokly_model::evidence::EvidenceOwner;
use mokly_model::usage::ComponentInputOwner;

use crate::references;

fn region(kind: RegionKind, children: Vec<Node>) -> Node {
    Node::Region {
        region: Region {
            id: "fixture".into(),
            kind,
        },
        children,
    }
}

fn instance(path: &str, key: &str, children: Vec<Node>) -> Node {
    region(
        RegionKind::Instance {
            path: path.into(),
            key: key.into(),
            local_id: path.into(),
            props_key: "props".into(),
        },
        children,
    )
}

fn slot(owner: ComponentInputOwner, children: Vec<Node>) -> Node {
    region(
        RegionKind::Slot {
            key: "slot".into(),
            name: "children".into(),
            instance_key: "inner-key".into(),
            owner,
        },
        children,
    )
}

fn image(url: &str) -> Node {
    element("img", &[("src", url)], vec![])
}

#[test]
fn base_href_supplies_no_resource_reference() {
    let tree = [
        element("base", &[("href", "elsewhere/")], vec![]),
        image("logo.svg"),
    ];
    let urls: Vec<_> = references::collect(&tree)
        .into_iter()
        .map(|item| item.url)
        .collect();
    assert_eq!(urls, ["logo.svg"]);
}

#[test]
fn collects_object_data_and_ignores_paragraph_metadata() {
    let tree = [
        element("object", &[("data", "a.pdf")], vec![]),
        element(
            "p",
            &[("data", "hello"), ("data-nav-href", "page.html#summary")],
            vec![],
        ),
    ];
    let urls: Vec<_> = references::collect(&tree)
        .into_iter()
        .map(|item| item.url)
        .collect();
    assert_eq!(urls, ["a.pdf"]);
}

#[test]
fn collects_embedded_document_references_only_from_iframes() {
    let tree = [
        element("iframe", &[("srcdoc", "<img src='in.svg'>")], vec![]),
        element("div", &[("srcdoc", "<img src='out.svg'>")], vec![]),
    ];
    let urls: Vec<_> = references::collect(&tree)
        .into_iter()
        .map(|item| item.url)
        .collect();
    assert_eq!(urls, ["in.svg"]);
}

#[test]
fn nested_regions_and_srcdoc_keep_exact_instance_keys_and_reference_order() {
    let tree = vec![
        instance(
            "outer",
            "outer-key",
            vec![
                element(
                    "iframe",
                    &[
                        ("src", "first.svg"),
                        (
                            "srcdoc",
                            "<img src='inline.svg'><link rel='preload' href='hint.css'>",
                        ),
                        ("poster", "last.svg"),
                    ],
                    vec![],
                ),
                instance(
                    "inner",
                    "inner-key",
                    vec![
                        image("inner.svg"),
                        slot(
                            ComponentInputOwner::Instance {
                                instance_key: "outer-key".into(),
                            },
                            vec![image("supplied.svg")],
                        ),
                        slot(ComponentInputOwner::Entry, vec![image("entry.svg")]),
                        region(
                            RegionKind::Ignore {
                                id: "ignored".into(),
                                material_key: None,
                            },
                            vec![image("ignored.svg")],
                        ),
                        region(
                            RegionKind::Root { path: "own".into() },
                            vec![image("root.svg")],
                        ),
                        element(
                            "link",
                            &[("rel", "PREFETCH STYLESHEET"), ("href", "style.css")],
                            vec![],
                        ),
                    ],
                ),
                image("tail.svg"),
            ],
        ),
        image("outside.svg"),
    ];
    let found = references::collect(&tree);
    let actual: Vec<_> = found
        .iter()
        .map(|item| {
            let owner = match &item.owner {
                EvidenceOwner::Entry => "entry",
                EvidenceOwner::Component { path } => path,
            };
            (
                item.url.as_str(),
                owner,
                item.instance_key.as_deref(),
                item.speculative,
                item.ignores.iter().map(String::as_str).collect::<Vec<_>>(),
            )
        })
        .collect();
    assert_eq!(
        actual,
        [
            ("first.svg", "outer", Some("outer-key"), false, vec![]),
            ("inline.svg", "outer", Some("outer-key"), false, vec![]),
            ("hint.css", "outer", Some("outer-key"), true, vec![]),
            ("last.svg", "outer", Some("outer-key"), false, vec![]),
            ("inner.svg", "inner", Some("inner-key"), false, vec![]),
            ("supplied.svg", "outer", Some("outer-key"), false, vec![]),
            ("entry.svg", "entry", None, false, vec![]),
            (
                "ignored.svg",
                "inner",
                Some("inner-key"),
                false,
                vec!["ignored"]
            ),
            ("root.svg", "own", None, false, vec![]),
            ("style.css", "inner", Some("inner-key"), false, vec![]),
            ("tail.svg", "outer", Some("outer-key"), false, vec![]),
            ("outside.svg", "entry", None, false, vec![]),
        ]
    );
}
