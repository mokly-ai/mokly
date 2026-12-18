//! Parse one input into a Mokly tree, and repair trees that hold an HTML `plaintext`.

use mokly_catalogue::html_driver::{TokenObserver, drive, drive_with_observer};
use mokly_catalogue::html_input::{HtmlInput, HtmlShape};
use mokly_model::catalogue::SourceLocation;

use crate::error::Result;
use crate::html_arena::{Arena, RenderedSource};
use crate::source_checks::SourceChecks;
use crate::tree::{self, Attribute, Node};
use crate::{attribute_handles, serialize};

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
    repair(nodes, shape, authored, path)
}

pub(crate) fn rendered(
    shape: HtmlShape,
    source: RenderedSource<'_>,
    saved_slot: bool,
) -> Result<Vec<Node>> {
    let text = &source.body.text;
    let checks = SourceChecks::rendered(source.body, shape, saved_slot);
    let nodes = drive_arena(text, shape, Arena::rendered(source), Some(&checks));
    checks.validate_rendered(|offset| source.location(offset))?;
    Ok(repair(nodes, shape, true, None))
}

fn repair(nodes: Vec<Node>, shape: HtmlShape, authored: bool, path: Option<&str>) -> Vec<Node> {
    if !contains_plaintext(&nodes) {
        return nodes;
    }
    let positions = authored.then(|| positions_before_plaintext(&nodes));
    let mut repaired = run_once(&serialize::html(&nodes), shape, authored, path, 1, 1, None);
    if let Some(positions) = positions {
        copy_positions(&mut repaired, &positions);
    }
    repaired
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

struct Annotations {
    source: Option<SourceLocation>,
    origin: Option<String>,
    handles: Vec<Attribute>,
}

fn positions_before_plaintext(nodes: &[Node]) -> Vec<Annotations> {
    let mut positions = Vec::new();
    for node in tree::walk(nodes) {
        let Node::Element(element) = node else {
            continue;
        };
        let plaintext = element.is_html() && element.name == "plaintext";
        positions.push(Annotations {
            source: element.source.clone(),
            origin: element.origin.clone(),
            handles: element
                .attributes
                .iter()
                .filter(|attribute| attribute_handles::is_marked(&attribute.value))
                .cloned()
                .collect(),
        });
        if plaintext {
            break;
        }
    }
    positions
}

fn copy_positions(nodes: &mut [Node], positions: &[Annotations]) {
    let mut pending: Vec<_> = nodes.iter_mut().rev().collect();
    let mut index = 0;
    while let Some(node) = pending.pop() {
        if let Node::Element(element) = node {
            if let Some(annotations) = positions.get(index) {
                element.source = annotations.source.clone();
                element.origin = annotations.origin.clone();
                for attribute in &annotations.handles {
                    element.set(&attribute.name, attribute.value.clone());
                }
            }
            let stop = element.is_html() && element.name == "plaintext";
            index += 1;
            if stop {
                break;
            }
        }
        if let Some(children) = node.children_mut() {
            pending.extend(children.iter_mut().rev());
        }
    }
}
