//! Template discovery through the same catalogue builder that Serve uses.

use mokly_catalogue::diagnostic::Code;
use mokly_catalogue::error::CatalogueError;
use serde_json::{from_value, json};

#[path = "support/definitions.rs"]
mod definitions;
#[path = "support/memory.rs"]
mod memory;

#[test]
fn prepared_catalogue_shares_compiled_bodies_and_saved_slots() {
    let prepared = memory::prepare(&json!({"files": {
        "specs/home.screen.html": concat!(
            "---\ntitle: Home\nprops: {rows: [{label: Ada, show: true}], row: Unused}\n---\n",
            "{% for row in rows %}",
            "<ui-panel label='$row.label' mokly-if='$row.show'></ui-panel>",
            "{% endfor %}"
        ),
        "specs/print.page.html": concat!(
            "---\ntitle: Print\n---\n",
            "<!doctype html><html><head><title>Print</title></head>",
            "<body>{{ range(3) | length }}</body></html>"
        ),
        "specs/panel.component.html": concat!(
            "---\ntitle: Panel\nelement: ui-panel\n",
            "propSchema: {type: object, additionalProperties: false, properties: {label: {type: string}}}\n",
            "slots: [children]\nvariants:\n",
            "  - slug: alternate\n    title: Alternate\n    props: {label: Lin}\n",
            "    slots: {children: '<b>{{ label }}</b>'}\n---\n",
            "<h2>{{label}}</h2><slot></slot>"
        ),
    }}))
    .unwrap();
    let engine = prepared.template_engine().unwrap();
    let expected = [
        ("specs/home.screen.html", vec!["rows"]),
        ("specs/print.page.html", vec![]),
        ("specs/panel.component.html", vec!["label"]),
        (
            "specs/panel.component.html:alternate:children",
            vec!["label"],
        ),
    ];
    for (name, reads) in expected {
        let analysis = engine
            .analysis(name)
            .unwrap_or_else(|| panic!("missing {name}"));
        assert_eq!(
            analysis
                .read_props
                .iter()
                .map(String::as_str)
                .collect::<Vec<_>>(),
            reads,
            "{name}"
        );
    }
    assert_eq!(prepared.warnings.len(), 1);
    assert_eq!(
        prepared.warnings[0].message,
        "prop \"row\" is not read by the body"
    );
}

#[test]
fn discovery_resolves_any_of_prop_paths() {
    let name = "specs/home.screen.html";
    let prepared = memory::prepare(&json!({"files": {name: r#"---
title: Home
propSchema:
  type: object
  additionalProperties: false
  properties:
    details:
      anyOf:
        - type: object
          additionalProperties: false
          properties:
            note: {type: string}
            dash-note: {type: string}
            show: {type: boolean}
        - anyOf:
            - type: object
              additionalProperties: false
              properties: {show: {type: boolean}}
            - type: string
props: {details: {dash-note: Ready, show: true}}
---
[{{ details.note }}/{{ details.dash-note }}]<i mokly-if='$details.show'>text</i>"#}}));
    assert_eq!(
        prepared
            .as_ref()
            .map(|prepared| prepared.warnings.len())
            .map_err(|error| format!("{error:?}")),
        Ok(0)
    );
    let prepared = prepared.unwrap();
    let engine = prepared.template_engine().unwrap();
    let props = from_value(json!({"details": {"dash-note": "Ready", "show": true}})).unwrap();
    let body = engine.render(name, &props).unwrap();
    assert_eq!(body.text.split('<').next(), Some("[/Ready]"));
}

#[test]
fn saved_slot_syntax_errors_name_the_authored_yaml_delimiter() {
    for (description, scalar, expected) in [
        (
            "",
            "|-\n        <p>Lead</p>\n        <p> {{ missing</p>",
            (13, 13),
        ),
        (
            "description: &broken \"<p>é \\u007b{ missing</p>\"\n",
            "*broken",
            (3, 28),
        ),
    ] {
        let source = format!(
            "---\ntitle: Panel\n{description}element: ui-panel\npropSchema: {{type: object, additionalProperties: false, properties: {{}}}}\nslots: [children]\nvariants:\n  - slug: saved\n    title: Saved\n    props: {{}}\n    slots:\n      children: {scalar}\n---\n<slot></slot>"
        );
        let error =
            memory::prepare(&json!({"files": {"specs/panel.component.html": source}})).unwrap_err();
        let CatalogueError::Invalid { issues, .. } = error else {
            panic!("{error:?}");
        };
        assert_eq!(issues.len(), 1, "{issues:?}");
        assert_eq!(issues[0].code, Code::HtmlTemplate);
        let location = issues[0].location.as_ref().unwrap();
        assert_eq!(location.path, "specs/panel.component.html");
        assert_eq!((location.line, location.column), expected, "{scalar:?}");
    }
}

#[test]
fn a_saved_slot_value_path_error_names_the_authored_attribute() {
    let error = memory::prepare(&json!({"files": {"specs/panel.component.html": r#"---
title: Panel
element: ui-panel
propSchema: {type: object, additionalProperties: false, properties: {}}
slots: [children]
variants:
  - slug: saved
    title: Saved
    props: {}
    slots:
      children: |
        <p mokly-if="$missing">Text</p>
---
<slot></slot>"#}}))
    .unwrap_err();
    let CatalogueError::Invalid { issues, .. } = error else {
        panic!("{error:?}");
    };
    assert_eq!(issues.len(), 1, "{issues:?}");
    assert_eq!(issues[0].code, Code::HtmlProps);
    let location = issues[0].location.as_ref().unwrap();
    assert_eq!(
        (location.path.as_str(), location.line, location.column),
        ("specs/panel.component.html", 12, 12)
    );
}

fn assert_issue_location(error: CatalogueError, code: Code, expected: (&str, usize, usize)) {
    let CatalogueError::Invalid { issues, .. } = error else {
        panic!("{error:?}");
    };
    assert_eq!(issues.len(), 1, "{issues:?}");
    assert_eq!(issues[0].code, code);
    let location = issues[0].location.as_ref().unwrap();
    assert_eq!(
        (location.path.as_str(), location.line, location.column),
        expected
    );
}

fn saved_slot_with_second_line(line: &str) -> CatalogueError {
    let source = format!(
        "---\ntitle: Panel\nelement: ui-panel\npropSchema: {{type: object, additionalProperties: false, properties: {{}}}}\nslots: [children]\nvariants:\n  - slug: saved\n    title: Saved\n    props: {{}}\n    slots:\n      children: |-\n        <p>Lead</p>\n        {line}\n---\n<slot></slot>"
    );
    memory::prepare(&json!({"files": {"specs/panel.component.html": source}})).unwrap_err()
}

#[test]
fn a_saved_slot_link_error_names_the_authored_attribute() {
    assert_issue_location(
        saved_slot_with_second_line(r#"<a href="mock:missing">Missing</a>"#),
        Code::UnknownLinkTarget,
        ("specs/panel.component.html", 13, 12),
    );
}

#[test]
fn a_saved_slot_markup_error_names_the_authored_tag() {
    assert_issue_location(
        saved_slot_with_second_line(r#"<slot name="missing"></slot>"#),
        Code::HtmlSlot,
        ("specs/panel.component.html", 13, 9),
    );
}

#[test]
fn an_entry_body_link_after_a_lone_cr_names_the_next_line() {
    let error = memory::prepare(&json!({"files": {"specs/home.screen.html": concat!(
        "---\ntitle: Home\n---\n<p>Lead</p>\r",
        r#"<a href="mock:missing">Missing</a>"#,
    )}}))
    .unwrap_err();
    assert_issue_location(
        error,
        Code::UnknownLinkTarget,
        ("specs/home.screen.html", 5, 4),
    );
}

#[test]
fn a_literal_link_with_template_comments_names_the_authored_attribute() {
    let result = memory::prepare(&json!({"files": {"specs/home.screen.html": concat!(
        "---\ntitle: Home\n---\n",
        r#"{# lead #}<a hr{# name #}ef="mock:mis{# value #}sing">Missing</a>"#,
    )}}));
    let issues = match result {
        Ok(_) => Vec::new(),
        Err(CatalogueError::Invalid { issues, .. }) => issues,
        Err(error) => panic!("{error:?}"),
    };
    assert_eq!(issues.len(), 1, "{issues:?}");
    let issue = &issues[0];
    assert_eq!(issue.code, Code::UnknownLinkTarget);
    assert_eq!(issue.message, "link target missing does not exist");
    let location = issue.location.as_ref().unwrap();
    assert_eq!(
        (location.path.as_str(), location.line, location.column),
        ("specs/home.screen.html", 4, 14)
    );
}

#[test]
fn the_end_of_a_saved_slot_names_the_end_of_its_yaml_scalar() {
    let prepared = memory::prepare(&json!({"files": {"specs/panel.component.html": r#"---
title: Panel
element: ui-panel
propSchema: {type: object, additionalProperties: false, properties: {}}
slots: [children]
variants:
  - slug: saved
    title: Saved
    props: {}
    slots:
      children: "<plaintext>Ra\u0077"
---
<slot></slot>"#}}))
    .unwrap();
    let variant = prepared
        .model
        .entries
        .iter()
        .find(|entry| entry.metadata.path == "panel/saved")
        .unwrap();
    let slot = &prepared.slot_fragments["panel/saved"]["children"];
    assert_eq!(slot.body, "<plaintext>Raw");
    let location = prepared.saved_slot_location(variant, "children", slot, slot.body.len());
    assert_eq!(
        (location.path.as_str(), location.line, location.column),
        ("specs/panel.component.html", 11, 37)
    );
}

#[test]
fn presence_checks_see_static_markup_after_an_unquoted_print() {
    let error = memory::prepare(&json!({"files": {"specs/home.screen.html": concat!(
        "---\ntitle: Home\nprops: {label: Ada}\n---\n",
        "{% if false %}<p title={{ label }} mokly-viewport='tablet'>x</p>{% endif %}"
    )}}))
    .unwrap_err();
    let CatalogueError::Invalid { issues, .. } = error else {
        panic!("{error:?}");
    };
    assert_eq!(issues.len(), 1, "{issues:?}");
    assert_eq!(issues[0].code, Code::HtmlAttribute);
    assert_eq!(
        issues[0].message,
        "mokly-viewport must be mobile or desktop"
    );
}

#[test]
fn computed_ignore_attribute_names_do_not_warn_or_hide_prop_reads() {
    let prepared = memory::prepare(&json!({"files": {"specs/home.screen.html": concat!(
        "---\ntitle: Home\nprops: {label: Ada}\n---\n",
        "<mokly-ignore id='clock' {{ 'material-key' }}='{{ label }}'>Home</mokly-ignore>"
    )}}))
    .unwrap();
    assert!(prepared.warnings.is_empty(), "{:?}", prepared.warnings);
}
