//! Normalization keeps generated fallback wrappers and reports actual parser moves.

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_catalogue::html_input::DeliveredHtml;
use mokly_catalogue::preparation::PreparedCatalogue;

use crate::noscript_tests::compose_document;
use crate::tree::{Node, Region, RegionKind, element, walk};
use crate::{parse, serialize, support};

use super::{ATTRIBUTE, reparse};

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
    let entry = catalogue
        .model
        .entries
        .iter()
        .find(|entry| entry.metadata.path == "home")
        .unwrap();
    let page = element("body", &[], vec![element("noscript", &[], children)]);
    reparse(vec![page], entry, catalogue)
}

/// Graft the component output into a table. The parser moves the output
/// but leaves its region markers in the table, so the element parent check must warn.
fn table_with_component(output: Node) -> Node {
    let component = Node::Region {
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
    };
    element("table", &[], vec![component])
}

fn foster_parented(parent: &str) -> Warning {
    Warning {
        code: "html-foster-parented",
        subject: WarningSubject::Entry("home".into()),
        message: format!("component element ui-note is moved out of <{parent}> by HTML parsing"),
    }
}
