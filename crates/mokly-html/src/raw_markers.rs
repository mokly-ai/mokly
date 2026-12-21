//! Markers in raw text remain text and produce only a route warning.

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::tree::{self, Node};

pub(crate) fn warnings(nodes: &[Node], route: &str, output: &mut Vec<Warning>) {
    for node in tree::walk(nodes) {
        if let Node::Element(element) = node
            && matches!(
                element.name.as_str(),
                "script" | "style" | "textarea" | "title"
            )
            && element
                .children
                .iter()
                .any(|node| matches!(node, Node::Text(text) if text.contains("<!--mokly-")))
        {
            output.push(Warning {
                code: "marker-in-raw-text",
                subject: WarningSubject::Route(route.into()),
                message: MessageText::from(fixed!("marker in raw text <"))
                    .input(&element.name)
                    .fixed(fixed!("> is ignored")),
            });
        }
    }
}
