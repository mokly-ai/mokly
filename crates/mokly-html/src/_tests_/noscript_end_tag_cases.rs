//! Published fallback placements after a breakout pops an authored element.

use mokly_catalogue::html_input::DeliveredHtml;

use crate::noscript_tests::compose_document;
use crate::tree::{Node, walk};
use crate::{parse, serialize, support};

use super::foster_parented;

const HTML: &str = "http://www.w3.org/1999/xhtml";
const SVG: &str = "http://www.w3.org/2000/svg";
const MATHML: &str = "http://www.w3.org/1998/Math/MathML";

type Placement<'a> = (&'a str, &'a str, &'a str, Option<&'a str>);

pub(super) fn assert_published_placements() {
    let mut failures = Vec::new();
    for (case, screen, warning_parent, label, after) in [
        (
            "SVG",
            concat!(
                "<noscript id='outer'><svg id='picture'><noscript id='inner'>",
                "<foreignObject id='point' width='100' height='40'>",
                "<math><g id='doomed'><ui-note></ui-note></g></math>",
                "<button id='label'>Fallback label</button></foreignObject></noscript>",
                "<rect id='after' width='20' height='20'/></svg></noscript><main id='tail'>Tail</main>",
            ),
            "g",
            ("button", HTML, "foreignObject", Some("point")),
            ("rect", SVG, "svg", Some("picture")),
        ),
        (
            "SVG with an authored ancestor",
            concat!(
                "<noscript id='outer'><svg id='picture'><g id='group'><noscript id='inner'>",
                "<foreignObject id='point' width='100' height='40'>",
                "<math><g id='doomed'><ui-note></ui-note></g></math>",
                "<button id='label'>Fallback label</button></foreignObject></noscript>",
                "<rect id='after' width='20' height='20'/></g></svg></noscript>",
                "<main id='tail'>Tail</main>",
            ),
            "g",
            ("button", SVG, "svg", Some("picture")),
            ("rect", SVG, "svg", Some("picture")),
        ),
        (
            "MathML",
            concat!(
                "<noscript id='outer'><math id='picture'><noscript id='inner'><mtext id='point'>",
                "<svg><mrow id='doomed'><ui-note></ui-note></mrow></svg>",
                "<button id='label'>Fallback label</button></mtext></noscript>",
                "<mi id='after'>x</mi></math></noscript><main id='tail'>Tail</main>",
            ),
            "mrow",
            ("button", HTML, "mtext", Some("point")),
            ("mi", MATHML, "math", Some("picture")),
        ),
    ] {
        let catalogue = support::prepared_html(screen, "<div id='component'>Component</div>");
        let document = compose_document(&catalogue);
        assert_eq!(
            document.warnings,
            [foster_parented(warning_parent)],
            "{case}"
        );
        let published = serialize::html(&document.tree);
        let browser = parse::html(DeliveredHtml::document(&published));
        for (id, expected) in [("label", label), ("after", after)] {
            let actual = placement_of(&browser, id);
            if actual != Some(expected) {
                failures.push(format!(
                    "{case} #{id}: expected {expected:?}, got {actual:?}"
                ));
            }
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

fn placement_of<'a>(nodes: &'a [Node], id: &str) -> Option<Placement<'a>> {
    walk(nodes).find_map(|node| {
        let Node::Element(parent) = node else {
            return None;
        };
        parent.children.iter().find_map(|node| match node {
            Node::Element(child) if child.get("id") == Some(id) => Some((
                child.name.as_str(),
                child.namespace.as_str(),
                parent.name.as_str(),
                parent.get("id"),
            )),
            _ => None,
        })
    })
}
