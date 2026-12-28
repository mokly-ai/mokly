//! Delivered callback HTML filters unknown wrapper attributes before composition.

use std::sync::Arc;

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::catalogue::EntryContent;
use unimock::{MockFn, Unimock, matching};

use crate::composition::{ComposeRequest, Composed, Composer, HtmlComposer};
use crate::error::Result;
use crate::fragment::{Fragment, FragmentRendererMock};
use crate::serialize;
use crate::tree::{self, Node, RegionKind};

use super::noscript_tests::compose_document;
use super::support;

fn compose_page(wrapper: &str) -> Result<Composed> {
    let mut catalogue = support::prepared("<p>Home</p>");
    catalogue.model.entries[0].metadata.path = "page".into();
    catalogue.model.entries[0].content = EntryContent::Page;
    let renderer = Arc::new(Unimock::new(
        FragmentRendererMock::render
            .next_call(matching!(_))
            .returns(Ok(Fragment {
                html: format!("<!doctype html><html><head></head><body>{wrapper}</body></html>"),
                ..Default::default()
            })),
    ));
    let entry = &catalogue.model.entries[0];
    HtmlComposer {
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
}

fn has_wrapper(document: &Composed) -> bool {
    tree::walk(&document.tree)
        .any(|node| matches!(node, Node::Element(element) if element.name == "mokly-ignore"))
}

#[test]
fn delivered_page_composition_filters_unknown_wrapper_attributes() {
    let document =
        compose_page("<mokly-ignore id='x' data-x='{{missing}}'>Text</mokly-ignore>").unwrap();
    assert!(!has_wrapper(&document));
}

#[test]
fn delivered_page_wrapper_link_attributes_are_not_validated() {
    for attribute in [
        "to='Not A Path'",
        "href='mock:Not A Path'",
        "data-nav-href='mock:Not A Path'",
    ] {
        let wrapper = format!("<mokly-ignore id='x' {attribute}>Text</mokly-ignore>");
        let document =
            compose_page(&wrapper).unwrap_or_else(|error| panic!("{attribute}: {error}"));
        assert!(!has_wrapper(&document), "{attribute}");
    }
}

#[test]
fn an_ignore_region_that_holds_only_a_shadow_template_stays_around_it_on_the_host() {
    let template = "<template shadowrootmode=\"open\">Shadow</template>";
    for (children, light) in [
        (
            format!("<mokly-ignore id='a'>{template}</mokly-ignore>"),
            "",
        ),
        (
            format!(
                "A<mokly-ignore id='b'><mokly-ignore id='a'>\n{template}\n</mokly-ignore></mokly-ignore>B"
            ),
            "A\n\nB",
        ),
        (
            format!(
                "<mokly-ignore id='a'><mokly-ignore id='c'><i mokly-viewport='desktop'>Desktop</i></mokly-ignore>{template}<mokly-ignore id='d'></mokly-ignore></mokly-ignore>"
            ),
            "",
        ),
    ] {
        let catalogue = support::prepared_html(
            &format!("<nobr><div>{children}<ui-note></ui-note></div></nobr>"),
            "<nobr>Light</nobr>",
        );
        let document = compose_document(&catalogue);
        let ignored = tree::walk(&document.tree)
            .find_map(|node| match node {
                Node::Region { region, children }
                    if matches!(&region.kind, RegionKind::Ignore { id, .. } if id == "a") =>
                {
                    Some(children)
                }
                _ => None,
            })
            .unwrap();
        assert_eq!(serialize::html(ignored), template, "{children}");
        let html = serialize::html(&document.tree);
        let start =
            format!("<nobr></nobr><div>{template}<nobr>{light}</nobr><nobr>Light</nobr></div>");
        assert!(html.contains(&start), "{html}");
    }
}
