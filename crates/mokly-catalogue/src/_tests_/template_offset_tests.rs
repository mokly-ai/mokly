//! Template prop failures name the authored characters behind decoded tokens.

use std::collections::{BTreeMap, BTreeSet};

use mokly_model::prop_schema::PropSchema;
use mokly_template::engine::Engine;

use crate::diagnostic::Code;
use crate::template_role::TemplateRole;
use crate::template_types::Template;
use crate::templates::{Validation, validate};

const HEADER: &str = "---\ntitle: Home\n---\n";
const PATH: &str = "specs/home.screen.html";

fn check(body: &str, line: usize, column: usize) {
    check_locations(body, &[(line, column)]);
}

fn check_locations(body: &str, expected: &[(usize, usize)]) {
    check_code(body, Code::HtmlProps, expected);
}

fn check_code(body: &str, code: Code, expected: &[(usize, usize)]) {
    let result = validate_body(HEADER, body);
    let locations: Vec<_> = result
        .issues
        .iter()
        .filter(|issue| issue.code == code)
        .map(|issue| {
            let location = issue.location.as_ref().unwrap();
            assert_eq!(location.path, PATH);
            (location.line, location.column)
        })
        .collect();
    assert_eq!(locations, expected, "{body:?}: {:?}", result.issues);
}

fn validate_body(header: &str, body: &str) -> Validation {
    let template = Template {
        source_path: PATH.into(),
        source: format!("{header}{body}"),
        body: body.into(),
        body_offset: header.len(),
        page: false,
    };
    validate(
        &mut Engine::new(),
        &template.source_path,
        &template,
        &PropSchema::default(),
        TemplateRole::EntryBody {
            path: "home",
            slots: None,
        },
        &BTreeMap::new(),
        &BTreeSet::new(),
    )
}

#[test]
fn attribute_value_substitution_names_its_opening_braces() {
    check("<p title=\"{{missing}}\">t</p>", 4, 11);
}

#[test]
fn attribute_value_after_references_names_its_opening_braces() {
    check("<p data-x=\"&amp;&amp; {{missing}}\">t</p>", 4, 23);
}

#[test]
fn text_after_references_names_its_opening_braces() {
    check("<p>&amp;&amp;&amp; {{missing}}</p>", 4, 20);
}

#[test]
fn text_after_crlf_names_its_opening_braces() {
    check("<p>\r\n\r\n  {{missing}}</p>", 6, 3);
}

#[test]
fn attribute_value_after_crlf_names_its_opening_braces() {
    check("<p title=\"\r\n\r\n  {{missing}}\">t</p>", 6, 3);
}

#[test]
fn text_after_cr_names_its_opening_braces() {
    check("<p>\r\r  {{missing}}</p>", 6, 3);
}

#[test]
fn attribute_value_after_cr_names_its_opening_braces() {
    check("<p title=\"\r\r  {{missing}}\">t</p>", 6, 3);
}

#[test]
fn reference_produced_braces_are_literal() {
    let result = validate_body(HEADER, "<p>&amp; &lbrace;&lbrace;missing}}</p>");
    assert!(result.issues.is_empty(), "{:?}", result.issues);
}

#[test]
fn text_after_empty_end_tags_names_its_opening_braces() {
    for (body, line, column) in [
        ("<p>a</>{{missing}}</p>", 4, 8),
        ("<p>a</>\n{{missing}}</p>", 5, 1),
        (
            "<p>a</>first line\nsecond line\nthird line\n          {{missing}}</p>",
            7,
            11,
        ),
        ("<p>a</>b</>{{missing}}</p>", 4, 12),
        ("<p></>{{missing}}</p>", 4, 7),
        ("<textarea>a</>{{missing}}</textarea>", 4, 15),
        ("<p title=\"a</>{{missing}}\">t</p>", 4, 15),
    ] {
        check(body, line, column);
    }
    let result = validate_body(HEADER, "<p>a</>&lbrace;&lbrace;missing}}</p>");
    assert!(result.issues.is_empty(), "{:?}", result.issues);
}

#[test]
fn each_substitution_after_empty_end_tag_names_its_own_braces() {
    check_locations("<p>{{first}}</>{{second}}</p>", &[(4, 4), (4, 16)]);
}

#[test]
fn plain_and_lf_text_keep_their_locations() {
    check("<p>ab {{missing}}</p>", 4, 7);
    check("<p>\n  {{missing}}</p>", 5, 3);
}

#[test]
fn utf8_and_bom_keep_character_columns() {
    check("<p>é中 {{missing}}</p>", 4, 7);
    check("\u{feff}<p>{{missing}}</p>", 4, 5);
}

#[test]
fn value_quotes_and_replaced_nul_keep_source_offsets() {
    for (body, column) in [
        ("<p title={{missing}}>t</p>", 10),
        ("<p title='{{missing}}'>t</p>", 11),
        ("<p title=\"{{missing}}\">t</p>", 11),
        ("<p title=\"\0{{missing}}\">t</p>", 12),
    ] {
        check(body, 4, column);
    }
}

#[test]
fn template_failures_name_the_authored_openers() {
    for (body, column) in [
        ("ordinary {{ name", 10),
        ("<p>ordinary {{ name</p>", 13),
        ("<p>{{ name | safe }}</p>", 4),
        ("<p>{% include 'file' %}</p>", 4),
        ("<p>{% if true %}yes</p>", 4),
    ] {
        let result = validate_body("---\r\ntitle: Home\r\n---\r\n", body);
        let issues: Vec<_> = result
            .issues
            .iter()
            .map(|issue| {
                let location = issue.location.as_ref().unwrap();
                (
                    issue.code.as_str(),
                    location.path.as_str(),
                    location.line,
                    location.column,
                )
            })
            .collect();
        assert_eq!(issues, [("html-template", PATH, 4, column)], "{body:?}");
    }
}

#[test]
fn template_analysis_reads_paths_with_whitespace_and_keeps_opening_offsets() {
    let cases: [(&str, &[(usize, &str)]); 3] = [
        (
            "{{ name }} / {{\tbadge.count\n}}",
            &[(1, "name"), (14, "badge.count")],
        ),
        ("{{ \t\n\r\u{000c}name\t }}", &[(1, "name")]),
        ("{{ badge .count }}", &[(1, "badge.count")]),
    ];
    for (body, expected) in cases {
        let result = validate_body(HEADER, body);
        assert_eq!(result.issues.len(), expected.len(), "{body:?}");
        for (issue, &(column, name)) in result.issues.iter().zip(expected) {
            assert_eq!(issue.code, Code::HtmlProps);
            assert_eq!(
                issue.message.joined(),
                format!("undeclared prop reference {name}")
            );
            let location = issue.location.as_ref().unwrap();
            assert_eq!(
                (location.path.as_str(), location.line, location.column),
                (PATH, 4, column)
            );
        }
    }
    check_code("{{\u{a0}name\u{a0}}}", Code::HtmlTemplate, &[(4, 1)]);
}
