//! Head style rules use the containing public document route as their evidence source.

use mokly_css::attribution::RuleObservation;
use mokly_css::inline_attribution;
use mokly_css::syntax::{self, Reference};
use mokly_graph::viewer_fonts;
use mokly_html::tree::{Node, RegionKind};
use mokly_model::namespace;

use crate::css_documents::ROOT;
use crate::css_documents::matching::DocumentCss;
use crate::error::Result;

/// Observe the changed ownerless head rules of one view. `sources` are the artifact
/// paths of the before and after documents, which differ for a moved entry, and
/// `route` is the evidence source of each observation.
pub(crate) fn compare(
    [before, after]: [&[Node]; 2],
    sources: [&str; 2],
    route: &str,
    css: &mut DocumentCss<'_>,
) -> Result<Vec<RuleObservation>> {
    let mut left = String::new();
    let mut right = String::new();
    collect(before, false, &mut left);
    collect(after, false, &mut right);
    if left == right {
        return Ok(Vec::new());
    }
    let left_references = syntax::references(&left);
    let right_references = syntax::references(&right);
    name_faces(&mut left, sources[0], &left_references);
    name_faces(&mut right, sources[1], &right_references);
    if left == right {
        return Ok(Vec::new());
    }
    let diff = css.memo.inline_diff(left.as_bytes(), right.as_bytes())?;
    let matches = css.matching(ROOT, &diff);
    let [before_tree, after_tree] = css.trees(ROOT);
    Ok(inline_attribution::observe(
        route,
        &matches,
        before_tree,
        after_tree,
    ))
}

/// Name each viewer face by its artifact path. A Markdown document names the
/// faces through the address of its own route, so its move to another depth
/// changes no rule.
pub(crate) fn name_faces(css: &mut String, source: &str, references: &[Reference]) {
    for reference in references.iter().rev() {
        if let Some(face) = viewer_fonts::face(source, reference)
            && css.get(reference.start..reference.end).is_some()
        {
            css.replace_range(
                reference.start..reference.end,
                &format!("url(\"{}\")", namespace::viewer(face)),
            );
        }
    }
}

fn collect(nodes: &[Node], head: bool, output: &mut String) {
    let mut pending: Vec<_> = nodes.iter().rev().map(|node| (node, head)).collect();
    while let Some((node, head)) = pending.pop() {
        match node {
            Node::Region { region, children }
                if !matches!(region.kind, RegionKind::Ignore { .. }) =>
            {
                pending.extend(children.iter().rev().map(|node| (node, head)))
            }
            Node::Element(element)
                if head
                    && element.name == "style"
                    && (element.style_attribution.is_some()
                        || element.style_owners.as_ref().is_none_or(Vec::is_empty)) =>
            {
                if let Some(records) = &element.style_attribution {
                    for record in records.iter().filter(|record| record.owners.is_empty()) {
                        output.push_str(&record.css);
                        output.push('\n');
                    }
                    continue;
                }
                for node in &element.children {
                    if let Node::Text(text) = node {
                        output.push_str(text);
                    }
                }
                output.push('\n');
            }
            Node::Element(element) if element.name != "template" => pending.extend(
                element
                    .children
                    .iter()
                    .rev()
                    .map(|node| (node, head || element.name == "head")),
            ),
            _ => {}
        }
    }
}

#[cfg(test)]
#[path = "_tests_/inline_styles_tests.rs"]
mod inline_styles_tests;
