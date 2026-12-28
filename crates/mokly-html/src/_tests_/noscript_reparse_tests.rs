//! Normalization keeps generated fallback wrappers and reports actual parser moves.

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_catalogue::html_input::DeliveredHtml;
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::noscript_tests::compose_document;
use crate::tree::{Node, Region, RegionKind, element, walk};
use crate::{parse, serialize, support};

use super::{ATTRIBUTE, reparse};

#[path = "noscript_end_tag_cases.rs"]
mod noscript_end_tag_cases;

#[test]
fn generated_foreign_fallback_wrappers_keep_one_clean_parent_without_warnings() {
    for (source, group, expected) in [
        (
            "<svg><noscript id='inner'><circle/></noscript><rect/></svg>",
            "g",
            "<g><noscript id=\"inner\"><circle></circle></g><rect></rect>",
        ),
        (
            "<math><noscript id='inner'><mi>x</mi></noscript><mo>+</mo></math>",
            "mrow",
            "<mrow><noscript id=\"inner\"><mi>x</mi></mrow><mo>+</mo>",
        ),
    ] {
        let catalogue = support::prepared_html("<noscript><ui-note></ui-note></noscript>", source);
        let document = compose_document(&catalogue);
        assert_eq!(document.warnings, [], "{source}");
        let parents: Vec<_> = walk(&document.tree)
            .filter_map(|node| match node {
                Node::Element(element) if element.name == group => Some(element),
                _ => None,
            })
            .collect();
        let [parent] = parents.as_slice() else {
            panic!("expected one {group} in the normalized tree: {parents:?}");
        };
        assert_eq!(parent.attributes, [], "{source}");
        assert!(matches!(
            parent.children.as_slice(),
            [Node::Element(inner)] if inner.name == "noscript" && inner.get("id") == Some("inner")
        ));
        let published = serialize::html(&document.tree);
        assert!(published.contains(expected), "{published}");
        assert_eq!(
            published.matches(&format!("<{group}")).count(),
            1,
            "{published}"
        );
        assert!(!published.contains(ATTRIBUTE), "{published}");
    }
}

#[test]
fn a_popped_foreign_fallback_wrapper_leaves_authored_ancestors_open() {
    for (body, parents) in [
        (
            concat!(
                "<svg id='outer'><g id='group'><foreignObject id='integration'><svg id='inner-svg'>",
                "<noscript><ui-note></ui-note></noscript><text id='label'>label</text>",
                "</svg></foreignObject></g></svg>",
                "<svg id='later-svg'><g id='later-group'><rect id='rect'/></g><circle id='circle'/></svg>",
            ),
            &[
                ("label", "foreignObject", "integration"),
                ("integration", "g", "group"),
                ("later-svg", "noscript", "fallback"),
                ("rect", "g", "later-group"),
                ("circle", "svg", "later-svg"),
            ][..],
        ),
        (
            concat!(
                "<math id='outer'><mrow id='group'><mtext id='integration'><math id='inner-math'>",
                "<noscript><ui-note></ui-note></noscript><mi id='label'>x</mi>",
                "</math></mtext></mrow></math><math id='later-math'><mo id='operator'>+</mo></math>",
            ),
            &[
                ("label", "mtext", "integration"),
                ("integration", "mrow", "group"),
                ("later-math", "noscript", "fallback"),
                ("operator", "math", "later-math"),
            ][..],
        ),
    ] {
        let fallback = format!("<noscript id='fallback'>{body}<p id='after'>after</p></noscript>");
        let catalogue = support::prepared_html(&fallback, "<div id='moved'>component</div>");
        let document = compose_document(&catalogue);
        for &(child, name, id) in parents {
            assert_eq!(
                parent_of(&document.tree, child),
                Some((name, Some(id))),
                "{child} in {body}"
            );
        }
        assert_eq!(
            parent_of(&document.tree, "after"),
            Some(("noscript", Some("fallback")))
        );
        assert_eq!(document.warnings, [foster_parented("noscript")]);
    }
    noscript_end_tag_cases::assert_published_placements();
}

#[test]
fn escaped_retry_keeps_a_generated_fallback_wrapper_without_warnings() {
    let source = "<noscript id='inner'>fallback</noscript>";
    let catalogue = support::prepared_html("<noscript><ui-note></ui-note></noscript>", source);
    let inner = parse::html(DeliveredHtml::fragment(source)).pop().unwrap();
    let fallback = element(
        "noscript",
        &[("id", "fallback")],
        vec![
            component_output(inner),
            element("span", &[("id", "later")], vec![]),
        ],
    );
    let mut children = parse::html(DeliveredHtml::fragment(
        "<math><annotation-xml></annotation-xml></math>",
    ));
    let annotation = children[0].children_mut().unwrap()[0]
        .children_mut()
        .unwrap();
    annotation.push(element("input", &[], vec![]));
    annotation.push(element(
        "svg",
        &[],
        vec![element(
            "foreignObject",
            &[],
            vec![element(
                "style",
                &[],
                vec![Node::Text("a{content:'<img src=x>'}".into())],
            )],
        )],
    ));
    children.push(fallback);
    let (tree, warnings) = reparse_body(children, &catalogue);
    let published = serialize::html(&tree);
    assert!(
        !walk(&tree).any(|node| matches!(node, Node::Element(element) if element.name == "img")),
        "{published}"
    );
    assert!(published.contains("&lt;img src=x&gt;"), "{published}");
    assert!(!published.contains(ATTRIBUTE), "{published}");
    assert_eq!(parent_of(&tree, "inner"), Some(("applet", None)));
    assert_eq!(
        parent_of(&tree, "later"),
        Some(("noscript", Some("fallback")))
    );
    assert_eq!(warnings, [], "{published}");
}

#[test]
fn authored_fallback_groups_keep_normal_parent_checks() {
    for (group, source) in [
        ("applet", "<div><applet><b>fallback</b></applet></div>"),
        ("g", "<svg><g><circle r='2'/></g></svg>"),
        ("mrow", "<math><mrow><mi>x</mi></mrow></math>"),
    ] {
        let catalogue = support::prepared_html("<noscript><ui-note></ui-note></noscript>", source);
        assert_eq!(compose_document(&catalogue).warnings, [], "{source}");

        let mut fragment = parse::html(DeliveredHtml::fragment(source));
        let mut root = fragment.pop().unwrap();
        let authored_group = root.take_children().pop().unwrap();
        let table = table_with_component(authored_group);
        let (tree, warnings) = reparse_fallback(vec![table], &catalogue);
        let published = serialize::html(&tree);
        assert!(
            published.contains(&format!("<noscript><{group}>")),
            "{published}"
        );
        assert_eq!(warnings, [foster_parented("table")], "{published}");
    }
}

#[test]
fn a_component_moved_inside_a_wrapped_noscript_still_warns() {
    let source = "<div id='moved'>component</div>";
    let catalogue = support::prepared_html("<noscript><ui-note></ui-note></noscript>", source);
    let moved = parse::html(DeliveredHtml::fragment(source)).pop().unwrap();
    let table = table_with_component(moved);
    let inner = element("noscript", &[("id", "inner")], vec![table]);
    let later = element("span", &[], vec![Node::Text("fallback".into())]);
    let (tree, warnings) = reparse_fallback(vec![inner, later], &catalogue);
    let published = serialize::html(&tree);
    assert!(
        published
            .contains("<applet><noscript id=\"inner\"><div id=\"moved\">component</div><table>"),
        "{published}"
    );
    assert_eq!(warnings, [foster_parented("table")]);
}

fn reparse_fallback(
    children: Vec<Node>,
    catalogue: &PreparedCatalogue,
) -> (Vec<Node>, Vec<Warning>) {
    reparse_body(vec![element("noscript", &[], children)], catalogue)
}

fn reparse_body(children: Vec<Node>, catalogue: &PreparedCatalogue) -> (Vec<Node>, Vec<Warning>) {
    let entry = catalogue
        .model
        .entries
        .iter()
        .find(|entry| entry.metadata.path == "home")
        .unwrap();
    reparse(vec![element("body", &[], children)], entry, catalogue).unwrap()
}

fn parent_of<'a>(nodes: &'a [Node], child_id: &str) -> Option<(&'a str, Option<&'a str>)> {
    walk(nodes).find_map(|node| {
        match node {
        Node::Element(parent) if parent.children.iter().any(|child| {
            matches!(child, Node::Element(element) if element.get("id") == Some(child_id))
        }) => Some((parent.name.as_str(), parent.get("id"))),
        _ => None,
    }
    })
}

/// Graft the component output into a table. The parser moves the output
/// but leaves its region markers in the table, so the element parent check must warn.
fn table_with_component(output: Node) -> Node {
    element("table", &[], vec![component_output(output)])
}

fn component_output(output: Node) -> Node {
    Node::Region {
        region: Region {
            id: "r-0".into(),
            kind: RegionKind::Instance {
                path: "note".into(),
                key: "note".into(),
                local_id: "note".into(),
                props_key: String::new(),
            },
        },
        children: vec![output],
    }
}

fn foster_parented(parent: &str) -> Warning {
    Warning {
        code: "html-foster-parented",
        subject: WarningSubject::Entry("home".into()),
        message: MessageText::from(fixed!("component element "))
            .input("ui-note")
            .fixed(fixed!(" is moved out of <"))
            .input(parent)
            .fixed(fixed!("> by HTML parsing")),
    }
}
