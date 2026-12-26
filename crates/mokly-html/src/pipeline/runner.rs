//! Parse one input into a Mokly tree, and repair trees that hold an HTML `plaintext`.

use std::cell::RefCell;
use std::collections::BTreeMap;

use mokly_catalogue::html_driver::{TokenObserver, drive, drive_with_observer};
use mokly_catalogue::html_input::{HtmlInput, HtmlShape};

use crate::html_arena::{Arena, RenderedSource};
use crate::parse_result::ParsedBody;
use crate::serialize;
use crate::source_checks::SourceChecks;
use crate::tree::{self, Node};

use super::locator::Locator;

/// Parse authored or delivered HTML with the shared driver.
pub(crate) fn parse(input: HtmlInput<'_>, observer: Option<&dyn TokenObserver>) -> Vec<Node> {
    let shape = input.shape();
    match input {
        HtmlInput::Authored(html) => {
            let origin = html.origin();
            run(
                html.text(),
                shape,
                true,
                origin.map(|origin| origin.path),
                origin.map_or(1, |origin| origin.line),
                origin.map_or(1, |origin| origin.column),
                observer,
            )
        }
        HtmlInput::Delivered(html) => run(html.text(), shape, false, None, 1, 1, observer),
    }
}

fn run(
    source: &str,
    shape: HtmlShape,
    authored: bool,
    path: Option<&str>,
    base_line: usize,
    base_column: usize,
    observer: Option<&dyn TokenObserver>,
) -> Vec<Node> {
    let nodes = run_once(
        source,
        shape,
        authored,
        path,
        base_line,
        base_column,
        observer,
    );
    repair(nodes, shape, authored)
}

pub(crate) fn rendered(
    shape: HtmlShape,
    source: RenderedSource<'_>,
    saved_slot: bool,
) -> ParsedBody {
    let text = &source.body.text;
    let checks = SourceChecks::rendered(source.body, shape, saved_slot);
    let repairs = RefCell::default();
    let arena = Arena::rendered(source, &repairs);
    let nodes = drive_arena(text, shape, arena, Some(&checks));
    let outcome = checks
        .validate_rendered(|offset| source.location(offset))
        .map(|()| repair(nodes, shape, true));
    ParsedBody {
        outcome,
        repairs: repairs.into_inner(),
    }
}

fn repair(nodes: Vec<Node>, shape: HtmlShape, authored: bool) -> Vec<Node> {
    if !contains_plaintext(&nodes) {
        return nodes;
    }
    let mut starts = BTreeMap::new();
    let (text, arena) = if authored {
        let text = serialize::with_start_tags(&nodes, &mut starts);
        (text, Arena::repairing(&starts))
    } else {
        (serialize::html(&nodes), Arena::new(false))
    };
    drive_arena(&text, shape, arena, None)
}

fn run_once(
    source: &str,
    shape: HtmlShape,
    authored: bool,
    path: Option<&str>,
    base_line: usize,
    base_column: usize,
    observer: Option<&dyn TokenObserver>,
) -> Vec<Node> {
    let arena = match path.filter(|_| authored) {
        Some(path) => Arena::located(Locator::new(source, path, base_line, base_column)),
        None => Arena::new(authored),
    };
    drive_arena(source, shape, arena, observer)
}

fn drive_arena(
    source: &str,
    shape: HtmlShape,
    arena: Arena<'_>,
    observer: Option<&dyn TokenObserver>,
) -> Vec<Node> {
    let nodes = match observer {
        Some(observer) => drive_with_observer(source, shape, arena, observer),
        None => drive(source, shape, arena),
    };
    if shape == HtmlShape::Fragment {
        nodes
            .into_iter()
            .flat_map(|mut node| match &mut node {
                Node::Element(element) if element.name == "html" => {
                    std::mem::take(&mut element.children)
                }
                _ => vec![node],
            })
            .collect()
    } else {
        nodes
    }
}

fn contains_plaintext(nodes: &[Node]) -> bool {
    tree::walk(nodes).any(|node| {
        matches!(node, Node::Element(element) if element.is_html() && element.name == "plaintext")
    })
}
