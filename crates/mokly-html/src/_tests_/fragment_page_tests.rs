//! The composer applies the rules of ignore regions and templates to JavaScript pages.

use std::sync::Arc;

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::catalogue::EntryContent;
use unimock::{MockFn, Unimock, matching};

use crate::composition::{ComposeRequest, Composer, HtmlComposer};
use crate::fragment::{Fragment, FragmentRendererMock};

use super::super::support;

#[test]
fn javascript_pages_turn_authored_ignore_elements_into_regions() {
    let mut catalogue = support::prepared("<p>Home</p>");
    catalogue.model.entries[0].metadata.path = "page".into();
    catalogue.model.entries[0].content = EntryContent::Page;
    let renderer = Arc::new(Unimock::new(
        FragmentRendererMock::render
            .next_call(matching!(_))
            .returns(Ok(Fragment {
                html: "<!doctype html><html><head></head><body><mokly-ignore-scope enabled='true'><mokly-ignore id='x'><p>Ignored</p></mokly-ignore></mokly-ignore-scope></body></html>".into(),
                ..Default::default()
            })),
    ));
    let entry = &catalogue.model.entries[0];
    let document = HtmlComposer {
        fragments: renderer,
    }
    .compose(&ComposeRequest {
        catalogue: &catalogue,
        entry,
        viewport: Viewport::Desktop,
        color_scheme: ColorScheme::Light,
        stylesheets: Vec::new(),
        instance_edits: None,
    })
    .unwrap();
    assert!(crate::tree::walk(&document.tree).any(|node| matches!(
        node,
        crate::tree::Node::Region { region, .. }
            if matches!(region.kind, crate::tree::RegionKind::Ignore { .. })
    )));
    assert!(crate::tree::walk(&document.tree).all(|node| {
        !matches!(node, crate::tree::Node::Element(element) if element.name == "mokly-ignore"
            || element.name == "mokly-ignore-scope")
    }));
}

#[test]
fn javascript_pages_apply_the_no_props_template_rule() {
    let mut catalogue = support::prepared("<p>Home</p>");
    catalogue.model.entries[0].metadata.path = "page".into();
    catalogue.model.entries[0].content = mokly_model::catalogue::EntryContent::Page;
    let renderer = Arc::new(Unimock::new(
        FragmentRendererMock::render
            .next_call(matching!(_))
            .returns(Ok(Fragment {
                html: "<!doctype html><html><head></head><body><p>{{label}}</p></body></html>"
                    .into(),
                ..Default::default()
            })),
    ));
    let entry = &catalogue.model.entries[0];
    let error = HtmlComposer {
        fragments: renderer,
    }
    .compose(&ComposeRequest {
        catalogue: &catalogue,
        entry,
        viewport: Viewport::Desktop,
        color_scheme: ColorScheme::Light,
        stylesheets: Vec::new(),
        instance_edits: None,
    })
    .unwrap_err();
    assert!(
        error
            .to_string()
            .contains("undeclared prop reference label")
    );
}
