//! Reuse, byte accounting, and concurrency at the parse cache boundary.

use std::cell::Cell;
use std::sync::Arc;

use mokly_catalogue::template_render::RenderedBody;
use mokly_catalogue::template_types::Template;
use mokly_model::catalogue::SourceLocation;
use mokly_model::data::Props;
use mokly_model::prop_schema::PropSchema;

use crate::html_arena::RenderedSource;
use crate::parse_result::ParsedBody;
use crate::pipeline::{locator::Locator, runner};
use crate::tree::Node;
use crate::{serialize, template_composition_tests};

use super::{MemoryParseCache, ParseCache};

fn parse(template: &Template, body: &RenderedBody) -> ParsedBody {
    let locator = Locator::authored(&template.source, &template.source_path);
    runner::rendered(
        template.html().shape(),
        RenderedSource {
            body,
            locate: &|offset| locator.locate(template.body_offset + offset),
            name: &template.source_path,
        },
        false,
    )
}

fn location(location: &SourceLocation) -> (&str, usize, usize) {
    (location.path.as_str(), location.line, location.column)
}

#[test]
fn a_hit_clones_the_tree_and_keeps_its_repair_locations() {
    let catalogue = template_composition_tests::prepare(&[(
        "report.screen.html",
        "---\ntitle: Report\n---\n</p>\n<main>Report</main>",
    )]);
    let template = &catalogue.templates["report"];
    let body = catalogue
        .render_template(template, &PropSchema::default(), &Props::default())
        .unwrap();
    let cache = MemoryParseCache::new(8192);
    let parses = Cell::new(0);
    let parse_body = || {
        parses.set(parses.get() + 1);
        parse(template, &body)
    };

    let fresh = parse(template, &body).read().unwrap();
    let mut first = cache
        .register(template.parse_key(&body))
        .wait(&parse_body)
        .read()
        .unwrap();
    assert_eq!(first, fresh);
    first.clear();
    let hit = cache.register(template.parse_key(&body)).wait(&parse_body);

    assert_eq!(parses.get(), 1);
    let tree = hit.read().unwrap();
    assert_eq!(tree, fresh);
    assert_eq!(serialize::html(&tree), "<p></p>\n<main>Report</main>");
    assert_eq!(hit.repairs.len(), 1);
    let repair = &hit.repairs[0];
    assert_eq!(repair.message, "No <p> tag to close");
    assert_eq!(
        location(repair.location.as_ref().unwrap()),
        ("specs/report.screen.html", 4, 1)
    );
}

#[test]
fn a_hit_keeps_the_output_error_and_its_location() {
    let catalogue = template_composition_tests::prepare(&[(
        "report.screen.html",
        "---\ntitle: Report\n---\n<p class='first' CLASS='second'>Report</p>",
    )]);
    let template = &catalogue.templates["report"];
    let body = catalogue
        .render_template(template, &PropSchema::default(), &Props::default())
        .unwrap();
    let cache = MemoryParseCache::new(8192);
    let parses = Cell::new(0);
    let parse_body = || {
        parses.set(parses.get() + 1);
        parse(template, &body)
    };

    let first = cache
        .register(template.parse_key(&body))
        .wait(&parse_body)
        .read()
        .unwrap_err();
    let hit = cache
        .register(template.parse_key(&body))
        .wait(&parse_body)
        .read()
        .unwrap_err();

    assert_eq!(parses.get(), 1);
    assert_eq!(first.to_string(), hit.to_string());
    assert!(hit.to_string().contains("duplicate attribute class"));
    assert_eq!(
        location(hit.location().unwrap()),
        ("specs/report.screen.html", 4, 18)
    );
}

fn text(bytes: usize) -> ParsedBody {
    ParsedBody {
        outcome: Ok(vec![Node::Text("a".repeat(bytes))]),
        repairs: Vec::new(),
    }
}

#[test]
fn evicts_the_least_recently_used_tree_when_bytes_run_out() {
    let cache = MemoryParseCache::new(8192);
    let first = cache.register([1; 32]).wait(&|| text(1024));
    let second = cache.register([2; 32]).wait(&|| text(1024));
    assert!(Arc::ptr_eq(
        &first,
        &cache.register([1; 32]).wait(&|| text(1024))
    ));
    let large = cache.register([3; 32]).wait(&|| text(4800));

    assert!(Arc::ptr_eq(
        &first,
        &cache.register([1; 32]).wait(&|| text(1024))
    ));
    assert!(Arc::ptr_eq(
        &large,
        &cache.register([3; 32]).wait(&|| text(4800))
    ));
    assert!(!Arc::ptr_eq(
        &second,
        &cache.register([2; 32]).wait(&|| text(1024))
    ));
    let state = cache.state.lock().unwrap();
    assert!(state.bytes <= 8192);
    assert_eq!(state.entries.len(), 2);
}

#[test]
fn an_oversize_tree_does_not_evict_a_cached_tree() {
    let cache = MemoryParseCache::new(4096);
    let kept = cache.register([1; 32]).wait(&|| text(1024));
    let large = cache.register([2; 32]).wait(&|| text(4096));
    assert_eq!(large.read().unwrap(), [Node::Text("a".repeat(4096))]);
    assert!(!Arc::ptr_eq(
        &large,
        &cache.register([2; 32]).wait(&|| text(4096))
    ));
    assert!(Arc::ptr_eq(
        &kept,
        &cache.register([1; 32]).wait(&|| text(1024))
    ));
}

#[test]
fn requests_registered_before_a_parse_share_its_tree() {
    let cache = MemoryParseCache::new(8192);
    let parses = Cell::new(0);
    let parse = || {
        parses.set(parses.get() + 1);
        text(1024)
    };
    let first = cache.register([1; 32]);
    let second = cache.register([1; 32]);
    let first_tree = first.wait(&parse);
    let second_tree = second.wait(&parse);

    assert_eq!(parses.get(), 1);
    assert!(Arc::ptr_eq(&first_tree, &second_tree));
}
