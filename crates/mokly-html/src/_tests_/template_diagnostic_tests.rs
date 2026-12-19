//! Template output failures and their coordinates through composition.

use mokly_catalogue::template_render::TemplateError;
use mokly_model::catalogue::SourceLocation;
use mokly_model::data::Props;
use mokly_model::prop_schema::PropSchema;

use crate::diagnostic_code::Code;
use crate::error::HtmlError;
use crate::html_arena::RenderedSource;
use crate::pipeline::{locator::Locator, runner};
use crate::serialize;

use super::template_composition_tests::{compose, prepare};

pub(super) fn assert_diagnostic(
    error: &HtmlError,
    expected_code: Code,
    detail: &str,
    expected_location: (&str, usize, usize),
) {
    let SourceLocation {
        path, line, column, ..
    } = error.location().unwrap();
    assert_eq!(
        (path.as_str(), *line, *column),
        expected_location,
        "{error}"
    );
    let mut issue = error;
    while let HtmlError::Attempt { source, .. } | HtmlError::Located { source, .. } = issue {
        issue = source;
    }
    let HtmlError::Invalid { code, message, .. } = issue else {
        panic!("expected an authoring diagnostic, got {issue}");
    };
    assert_eq!(*code, expected_code);
    let message = message.joined();
    assert!(message.contains(detail), "{error}");
    assert!(!message.contains("(in specs/"), "{error}");
}

#[test]
fn duplicate_attributes_are_checked_in_each_rendered_variant() {
    let catalogue = prepare(&[(
        "home.screen.html",
        r#"---
title: Home
props: { duplicate: false }
variants: [{slug: duplicate, title: Duplicate, props: {duplicate: true}}]
---
{% if duplicate %}
  <p class="first" CLASS="second">Two</p>
{% else %}
  <p class="single">One</p>
{% endif %}"#,
    )]);
    let html = serialize::html(&compose(&catalogue, "home").unwrap().tree);
    assert!(html.contains("<p class=\"single\">One</p>"), "{html}");
    let error = compose(&catalogue, "home/duplicate").unwrap_err();
    assert_diagnostic(
        &error,
        Code::BuildInvalid,
        "duplicate attribute class",
        ("specs/home.screen.html", 7, 20),
    );
}

#[test]
fn a_page_can_render_its_document_wrappers_from_one_branch() {
    let catalogue = prepare(&[(
        "report.page.html",
        r#"---
title: Report
---
{% if true %}
<!doctype html><html><head><title>Report</title></head><body>One</body></html>
{% else %}
<!doctype html><html><head><title>Alternate</title></head><body>Two</body></html>
{% endif %}"#,
    )]);
    let html = serialize::html(&compose(&catalogue, "report").unwrap().tree);
    assert!(html.contains("<title>Report</title>"), "{html}");
}

#[test]
fn a_page_with_missing_wrappers_fails_when_composed() {
    let catalogue = prepare(&[(
        "statement.page.html",
        "---\ntitle: Home\n---\n<main>Statement</main>\n",
    )]);
    assert_diagnostic(
        &compose(&catalogue, "statement").unwrap_err(),
        Code::HtmlElement,
        "page must start with <!doctype html> and contain one html, head and body element",
        ("specs/statement.page.html", 4, 1),
    );
}

#[test]
fn a_forbidden_tag_from_a_macro_names_the_macro_call() {
    let catalogue = prepare(&[(
        "home.screen.html",
        "---\r\ntitle: Home\r\nprops: { tag: script }\r\n---\r\n{% macro element(tag) %}<{{ tag }}></{{ tag }}>{% endmacro %}\r  é {{ element(tag) }}",
    )]);
    assert_diagnostic(
        &compose(&catalogue, "home").unwrap_err(),
        Code::HtmlElement,
        "forbidden element script",
        ("specs/home.screen.html", 6, 5),
    );
}

#[test]
fn a_render_failure_after_lowering_names_the_authored_expression() {
    let catalogue = prepare(&[(
        "home.screen.html",
        "---\ntitle: Home\n---\n{% set row = {} %}\r<p hidden='{{ true }}'>é {{ row.missing }}</p>",
    )]);
    assert_diagnostic(
        &compose(&catalogue, "home").unwrap_err(),
        Code::HtmlTemplate,
        "undefined value",
        ("specs/home.screen.html", 5, 26),
    );
}

#[test]
fn a_line_only_render_failure_names_the_authored_opener() {
    let nested = format!(
        "---\r\ntitle: Home\r\n---\r\n<p hidden\r\n  = '{{{{ true }}}}'>Intro</p>\r\n{}é {{% with n = 1 %}}{{{{ true }}}}\r\n{}",
        "  {% with n = 1 %}\r\n".repeat(127),
        "{% endwith %}".repeat(128),
    );
    let no_tag = "---\ntitle: Home\n---\n<p>Intro</p>\n  {{ range(\n    1, 5, 0) }}\n  {{ true }}";
    for (source, lowered_line, authored_line, column, detail) in [
        (nested.as_str(), 258, 133, 3, "recursion limit exceeded"),
        (no_tag, 4, 5, 3, "cannot create range with step of 0"),
    ] {
        let catalogue = prepare(&[("home.screen.html", source)]);
        let template = &catalogue.templates["home"];
        let failure = catalogue
            .render_template(template, &PropSchema::default(), &Props::default())
            .unwrap_err();
        let TemplateError::Render { source, .. } = failure else {
            panic!("expected a render error, got {failure}");
        };
        assert_eq!(source.line(), Some(lowered_line));
        assert_eq!(source.range(), None);
        assert_diagnostic(
            &compose(&catalogue, "home").unwrap_err(),
            Code::HtmlTemplate,
            detail,
            ("specs/home.screen.html", authored_line, column),
        );
    }
}

#[test]
fn a_multiline_failure_names_its_tag_when_the_next_tag_starts_on_the_same_line() {
    let catalogue = prepare(&[(
        "home.screen.html",
        "---\ntitle: Home\n---\n<p>Intro</p>\n  {{ range(\n    1, 5, 0) }} {{ true }}",
    )]);
    assert_diagnostic(
        &compose(&catalogue, "home").unwrap_err(),
        Code::HtmlTemplate,
        "cannot create range with step of 0",
        ("specs/home.screen.html", 5, 3),
    );
}

#[test]
fn an_undefined_value_reports_its_expression_without_lowered_line_numbers() {
    let catalogue = prepare(&[(
        "home.screen.html",
        "---\ntitle: Home\n---\n{% set missing = {}.part %}\n<p>{{ missing }}</p>",
    )]);
    let error = compose(&catalogue, "home").unwrap_err();
    assert_diagnostic(
        &error,
        Code::HtmlTemplate,
        "is undefined",
        ("specs/home.screen.html", 5, 4),
    );
    assert!(!error.to_string().contains("from line"), "{error}");
}

#[test]
fn a_fuel_failure_names_the_authored_template_tag() {
    let catalogue = prepare(&[(
        "home.screen.html",
        "---\ntitle: Home\n---\n<p>Before</p>\n  {{ range(100000) | list | list | list | list | length }}",
    )]);
    assert_diagnostic(
        &compose(&catalogue, "home").unwrap_err(),
        Code::HtmlTemplate,
        "fuel",
        ("specs/home.screen.html", 5, 3),
    );
}

#[test]
fn duplicate_attributes_in_saved_slots_name_the_yaml_attribute() {
    let catalogue = prepare(&[(
        "note.component.html",
        r#"---
title: Note
element: ui-note
propSchema: {type: object, additionalProperties: false, properties: {}}
slots: [children]
variants:
  - slug: saved
    title: Saved
    props: {}
    slots:
      children: |
        <b class="first"
           CLASS="second">Slot</b>
---
<slot></slot>"#,
    )]);
    assert_diagnostic(
        &compose(&catalogue, "note/saved").unwrap_err(),
        Code::BuildInvalid,
        "duplicate attribute class",
        ("specs/note.component.html", 13, 12),
    );
}

#[test]
fn the_rendered_parser_reports_repairs_at_their_authored_positions() {
    let catalogue = prepare(&[(
        "home.screen.html",
        "---\ntitle: Home\n---\n{% macro fragment() %}</p>{% endmacro %}\n  {{ fragment() }}\r\n<div>",
    )]);
    let template = &catalogue.templates["home"];
    let body = catalogue
        .render_template(template, &PropSchema::default(), &Props::default())
        .unwrap();
    let locator = Locator::authored(&template.source, &template.source_path);
    let source = RenderedSource {
        body: &body,
        locate: &|offset| locator.locate(template.body_offset + offset),
        name: &template.source_path,
    };
    let parsed = runner::rendered(template.html().shape(), source, false);
    parsed.outcome.unwrap();
    let repairs: Vec<_> = parsed
        .repairs
        .iter()
        .map(|repair| {
            let location = repair.location.as_ref().unwrap();
            (
                location.path.as_str(),
                location.line,
                location.column,
                repair.message.as_ref(),
            )
        })
        .collect();
    assert_eq!(
        repairs,
        [
            ("specs/home.screen.html", 5, 3, "No <p> tag to close"),
            (
                "specs/home.screen.html",
                6,
                6,
                "Unexpected open tag at end of body"
            ),
        ],
    );
}
