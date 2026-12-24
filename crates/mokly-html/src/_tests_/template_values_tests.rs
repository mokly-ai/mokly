//! Prop reads and whole-attribute values through catalogue discovery and composition.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Arc;

use mokly_catalogue::error::{CatalogueError, Result};
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::catalogue::EntryContent;
use mokly_model::data::DataValue;
use serde_json::json;
use unimock::Unimock;

use crate::composition::ComposeRequest;
use crate::tree::{Element, Node, walk};
use crate::{root_inputs, serialize, source_locations};

use super::support;
use super::template_composition_tests::compose;

fn prepare(body: &str) -> Result<PreparedCatalogue> {
    support::try_prepare(
        BTreeMap::from([(
            PathBuf::from("/repo/specs/home.screen.html"),
            format!(
                r#"---
title: Home
props: {{ label: "<A & B>", enabled: true, disabled: false, badge: {{count: 2}} }}
propSchema:
  type: object
  additionalProperties: false
  properties:
    label: {{ type: string }}
    enabled: {{ type: boolean }}
    disabled: {{ type: boolean }}
    optional: {{ type: string }}
    badge:
      type: object
      additionalProperties: false
      properties: {{ count: {{ type: integer }} }}
---
{body}"#
            ),
        )]),
        Arc::new(Unimock::new(())),
    )
}

fn element<'a>(nodes: &'a [Node], name: &str) -> &'a Element {
    walk(nodes)
        .find_map(|node| match node {
            Node::Element(element) if element.name == name => Some(element),
            _ => None,
        })
        .unwrap()
}

fn check_rejected(body: &str) {
    assert!(
        matches!(prepare(body), Err(CatalogueError::Invalid { .. })),
        "{body}"
    );
}

#[test]
fn substitutions_accept_ascii_spacing_in_text_dotted_paths_and_raw_styles() {
    for spacing in ["", " ", "\t", "\n", "\r", "\u{000c}", " \t\n\r\u{000c}"] {
        let text = format!(
            "{{{{{spacing}label{spacing}}}}}/{{{{{spacing}badge.count{spacing}}}}}/{{{{{spacing}optional{spacing}}}}}"
        );
        let catalogue = prepare(&format!("<p>{text}</p><style>{text}</style>")).unwrap();
        let document = compose(&catalogue, "home").unwrap();
        assert_eq!(
            element(&document.tree, "p").children,
            [Node::Text("<A & B>/2/".into())],
            "{spacing:?}"
        );
        assert_eq!(
            element(&document.tree, "style").children,
            [Node::Text("&lt;A &amp; B&gt;/2/".into())],
            "{spacing:?}"
        );
    }
}

#[test]
fn raw_style_prints_keep_apostrophes_and_url_slashes() {
    let catalogue = prepare(concat!(
        "{% set name = \"O'Connor\" %}{% set src = '/img/a.png' %}",
        "<style>p::before { content: \"{{ name }}\"; background: url({{ src }}); }</style>"
    ))
    .unwrap();
    let document = compose(&catalogue, "home").unwrap();
    assert_eq!(
        element(&document.tree, "style").children,
        [Node::Text(
            "p::before { content: \"O'Connor\"; background: url(/img/a.png); }".into()
        )]
    );
}

#[test]
fn escaped_values_in_style_use_raw_text_escaping() {
    let catalogue = prepare(concat!(
        "{% set src = \"/img/O'Connor.png\" %}{% set captured %}{{ src }}{% endset %}",
        "<style>p { background: url(\"{{ src | escape }}\"); } /* {{ captured }} {{ label | escape }} */</style>"
    )).unwrap();
    let document = compose(&catalogue, "home").unwrap();
    assert_eq!(
        element(&document.tree, "style").children,
        [Node::Text("p { background: url(\"/img/O'Connor.png\"); } /* /img/O'Connor.png &lt;A &amp; B&gt; */".into())]
    );
}

#[test]
fn exact_attribute_substitutions_preserve_boolean_and_optional_rules() {
    for spacing in ["", " ", "\t\r\n\u{000c}"] {
        for (name, expected) in [
            ("enabled", Some("")),
            ("disabled", None),
            ("optional", None),
            ("badge.count", Some("2")),
        ] {
            let text = format!("{{{{{spacing}{name}{spacing}}}}}");
            let catalogue = prepare(&format!("<p data-value=\"{text}\"></p>")).unwrap();
            let document = compose(&catalogue, "home").unwrap();
            assert_eq!(element(&document.tree, "p").get("data-value"), expected);
        }
    }
    let catalogue =
        prepare("<p title='prefix {{ label }} suffix' data-value=' {{ enabled }} '></p>").unwrap();
    let document = compose(&catalogue, "home").unwrap();
    let paragraph = element(&document.tree, "p");
    assert_eq!(paragraph.get("title"), Some("prefix <A & B> suffix"));
    assert_eq!(paragraph.get("data-value"), Some(" true "));
}

#[test]
fn a_comment_cannot_end_an_unquoted_value_before_a_literal_suffix() {
    let catalogue = prepare("<p title={{ 'A' }}{# note #}-x></p>").unwrap();
    let document = compose(&catalogue, "home").unwrap();
    assert_eq!(element(&document.tree, "p").get("title"), Some("A-x"));
}

#[test]
fn a_statement_suffix_is_part_of_the_value_until_html_whitespace() {
    let catalogue = prepare(concat!(
        "<p title={{ 'A' }}{% if enabled %}-x{% endif %}></p>",
        "<button disabled={{ disabled }}{% if enabled %} hidden{% endif %}></button>"
    ))
    .unwrap();
    let document = compose(&catalogue, "home").unwrap();
    assert_eq!(element(&document.tree, "p").get("title"), Some("A-x"));
    let button = element(&document.tree, "button");
    assert_eq!(button.get("disabled"), None);
    assert_eq!(button.get("hidden"), Some(""));
}

#[test]
fn spaces_from_a_print_stay_in_a_mixed_unquoted_value() {
    let catalogue = prepare("<p title=Task-{{label}}></p>").unwrap();
    let document = compose(&catalogue, "home").unwrap();
    assert_eq!(
        element(&document.tree, "p").get("title"),
        Some("Task-<A & B>")
    );
}

#[test]
fn empty_prints_leave_an_empty_attribute_and_keep_the_next_attribute() {
    let catalogue =
        prepare("{% set a = '' %}{% set b = '' %}<p title={{a}}{{b}} class=x></p>").unwrap();
    let document = compose(&catalogue, "home").unwrap();
    let paragraph = element(&document.tree, "p");
    assert_eq!(
        (paragraph.get("title"), paragraph.get("class")),
        (Some(""), Some("x"))
    );
}

#[test]
fn mixed_unquoted_values_include_their_balanced_blocks() {
    let catalogue = prepare(concat!(
        "{% set x = enabled %}{% set kind = 'task urgent' %}",
        "<p class=btn{% if x %}-{{ kind }}{% endif %}></p>"
    ))
    .unwrap();
    let document = compose(&catalogue, "home").unwrap();
    assert_eq!(
        element(&document.tree, "p").get("class"),
        Some("btn-task urgent")
    );
}

#[test]
fn spacing_keeps_reference_validation_and_preserves_decoded_braces() {
    for text in ["{{ missing }}", "{{ badge }}", "{{\u{a0}label\u{a0}}}"] {
        check_rejected(&format!("<p>{text}</p>"));
        check_rejected(&format!("<p title=\"{text}\"></p>"));
    }
    let catalogue = prepare("<p title='{{ badge .count }}'>{{ badge .count }}</p>").unwrap();
    let document = compose(&catalogue, "home").unwrap();
    let paragraph = element(&document.tree, "p");
    assert_eq!(paragraph.get("title"), Some("2"));
    assert_eq!(paragraph.children, [Node::Text("2".into())]);

    let catalogue = prepare("<p>literal &#123;{ label</p>").unwrap();
    let document = compose(&catalogue, "home").unwrap();
    assert_eq!(
        element(&document.tree, "p").children,
        [Node::Text("literal {{ label".into())]
    );
}

#[test]
fn substitutions_read_only_declared_scalars_and_preserve_decoded_braces() {
    let catalogue = prepare("<p>{{label}}/{{badge.count}}/{{optional}}/&#123;{open</p>").unwrap();
    let document = compose(&catalogue, "home").unwrap();
    assert_eq!(
        element(&document.tree, "p").children,
        [Node::Text("<A & B>/2//{{open".into())]
    );
    check_rejected("<p>{{missing}}</p>");
    check_rejected("<p>{{badge}}</p>");
    let EntryContent::Screen { visual, .. } = &catalogue.model.entries[0].content else {
        panic!("expected a screen");
    };
    assert_eq!(visual.props["label"], DataValue::String("<A & B>".into()));
}

#[test]
fn a_value_path_render_failure_names_its_authored_attribute() {
    let catalogue = support::prepared(
        "{% for row in [label] %}\n  <p mokly-if=\"$row\">Text</p>\n{% endfor %}",
    );
    let error = compose(&catalogue, "home").unwrap_err();
    let location = error.location().unwrap();
    assert_eq!(
        (location.path.as_str(), location.line, location.column),
        ("specs/home.screen.html", 6, 6)
    );
    assert!(error.to_string().contains("mokly-if value must be boolean"));
}

#[test]
fn saved_slot_plaintext_repair_matches_authored_fragments() {
    let source = "<p><a href=\"mock:home\">Home</p><plaintext>Raw";
    let catalogue = support::prepared_html_with_front_matter(
        "<p>Home</p>",
        "<slot></slot>",
        &format!(
            "slots: [children]\nvariants:\n  - slug: saved\n    title: Saved\n    props: {{}}\n    slots:\n      children: {}\n",
            json!(source)
        ),
    );
    let entry = catalogue
        .model
        .entries
        .iter()
        .find(|entry| entry.metadata.path == "note/saved")
        .unwrap();
    let request = ComposeRequest {
        catalogue: &catalogue,
        entry,
        viewport: Viewport::Desktop,
        color_scheme: ColorScheme::Light,
        stylesheets: Vec::new(),
        instance_edits: None,
    };
    let slot = &catalogue.slot_fragments["note/saved"]["children"];
    let mut supplier = root_inputs::context(request.catalogue, request.entry).unwrap();
    let actual = source_locations::render_slot(
        request.catalogue,
        request.entry,
        slot,
        "children",
        &mut supplier,
    )
    .unwrap();
    let expected = support::authored(source, "fixture.html", false);
    assert_eq!(serialize::html(&actual), serialize::html(&expected));
    let plaintext = walk(&actual)
        .find_map(|node| match node {
            Node::Element(element) if element.name == "plaintext" => Some(element),
            _ => None,
        })
        .expect("plaintext element");
    assert!(walk(&plaintext.children).all(|node| !matches!(node, Node::Element(_))));
}
