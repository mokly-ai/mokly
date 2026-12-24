//! Authored templates render markup, values, and source locations before composition.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Arc;

use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_model::axes::{ColorScheme, Viewport};
use unimock::Unimock;

use crate::composition::{ComposeRequest, Composed, Composer, HtmlComposer};
use crate::error::Result;
use crate::serialize;

use super::support;

pub(super) fn prepare(files: &[(&str, &str)]) -> PreparedCatalogue {
    let files: BTreeMap<_, _> = files
        .iter()
        .map(|(name, source)| {
            (
                PathBuf::from(format!("/repo/specs/{name}")),
                (*source).into(),
            )
        })
        .collect();
    support::prepare(files, Arc::new(Unimock::new(())))
}

pub(super) fn compose(catalogue: &PreparedCatalogue, path: &str) -> Result<Composed> {
    compose_with(
        catalogue,
        path,
        HtmlComposer {
            fragments: Arc::new(Unimock::new(())),
        },
    )
}

pub(super) fn compose_with(
    catalogue: &PreparedCatalogue,
    path: &str,
    composer: HtmlComposer,
) -> Result<Composed> {
    let entry = catalogue
        .model
        .entries
        .iter()
        .find(|entry| entry.metadata.path == path)
        .unwrap();
    composer.compose(&ComposeRequest {
        catalogue,
        entry,
        viewport: Viewport::Desktop,
        color_scheme: ColorScheme::Light,
        stylesheets: Vec::new(),
        instance_edits: None,
    })
}

#[test]
fn list_and_branch_markup_parses_after_the_template_runs() {
    let catalogue = prepare(&[(
        "home.screen.html",
        r#"---
title: Home
props: { tasks: [Draft, Publish], heading: true }
variants: [{slug: plain, title: Plain, props: {heading: false}}]
---
{% if heading %}<h2>{% else %}<p>{% endif %}
{{ tasks | length }} {{ tasks | length | plural("task", "tasks") }}
{% if heading %}</h2>{% else %}</p>{% endif %}
<ul>{% for task in tasks %}<li>{{ task }}</li>{% endfor %}</ul>"#,
    )]);
    let html = serialize::html(&compose(&catalogue, "home").unwrap().tree);
    assert!(html.contains("<h2>\n2 tasks\n</h2>"), "{html}");
    assert!(
        html.contains("<ul><li>Draft</li><li>Publish</li></ul>"),
        "{html}"
    );
    let plain = serialize::html(&compose(&catalogue, "home/plain").unwrap().tree);
    assert!(plain.contains("<p>\n2 tasks\n</p>"), "{plain}");
}

#[test]
fn a_page_renders_loops_inside_style_and_title() {
    let catalogue = prepare(&[(
        "report.page.html",
        r#"---
title: Report
---
<!doctype html><html><head>
<style>{% for n in range(1, 3) %}.row-{{ n }}{width:{{ n }}px}{% endfor %}</style>
<title>{% for name in ["Ada & Lin", "Pat"] %}{{ name }} {% endfor %}</title>
</head><body></body></html>"#,
    )]);
    let html = serialize::html(&compose(&catalogue, "report").unwrap().tree);
    assert!(
        html.contains("<style>.row-1{width:1px}.row-2{width:2px}</style>"),
        "{html}"
    );
    assert!(html.contains("<title>Ada &amp; Lin Pat </title>"), "{html}");
}

#[test]
fn recursive_macros_render_nested_elements() {
    let catalogue = prepare(&[(
        "home.screen.html",
        r#"---
title: Home
---
{% macro count(n) %}<b>{{ n }}{% if n > 1 %}{{ count(n - 1) }}{% endif %}</b>{% endmacro %}
<main>{{ count(3) }}</main>"#,
    )]);
    let html = serialize::html(&compose(&catalogue, "home").unwrap().tree);
    assert!(
        html.contains("<main><b>3<b>2<b>1</b></b></b></main>"),
        "{html}"
    );
}
