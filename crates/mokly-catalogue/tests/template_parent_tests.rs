//! Parent-dependent discovery checks across template blocks.

use mokly_catalogue::error::CatalogueError;
use serde_json::json;

#[path = "support/definitions.rs"]
mod definitions;
#[path = "support/memory.rs"]
mod memory;

fn assert_no_diagnostics(body: &str) {
    let result = memory::prepare(&json!({"files": {
        "specs/home.screen.html": format!("---\ntitle: Home\n---\n{body}"),
        "specs/panel.component.html": concat!(
            "---\ntitle: Panel\nelement: ui-panel\n",
            "propSchema: {type: object, additionalProperties: false, properties: {}}\n",
            "slots: [title]\n---\n",
            "<slot name='title'></slot>"
        ),
    }}));
    let diagnostics = match result {
        Ok(prepared) => prepared
            .warnings
            .iter()
            .map(|warning| format!("{}: {}", warning.code, warning.message.joined()))
            .collect::<Vec<_>>(),
        Err(CatalogueError::Invalid { issues, .. }) => issues
            .iter()
            .map(|issue| format!("{}: {}", issue.code.as_str(), issue.message.joined()))
            .collect(),
        Err(error) => panic!("{error:?}"),
    };
    assert_eq!(diagnostics, Vec::<String>::new(), "{body}");
}

#[test]
fn matching_if_arms_leave_one_panel_and_keep_its_sibling_outside() {
    assert_no_diagnostics(concat!(
        "{% if true %}<ui-panel>{% set marker = '%} {% endif %}' %}{# {% endif %} #}",
        "{% elif false %}<ui-panel>{% else %}<ui-panel>{% endif %}",
        "<b slot='title'>Title</b></ui-panel><p>Sibling</p>"
    ));
}

#[test]
fn if_without_else_can_leave_the_parent_unknown() {
    assert_no_diagnostics(concat!(
        "{% set show = true %}{% if show %}<ui-panel>{% endif %}",
        "{% if not show %}<p>Outside</p>{% endif %}",
        "{% if show %}<b slot='title'>Title</b></ui-panel>{% endif %}"
    ));
}

#[test]
fn text_after_else_uses_the_parent_of_that_arm() {
    assert_no_diagnostics(concat!(
        "{% set show = true %}{% if show %}<ui-panel><b slot='title'>Title</b>",
        "{% else %}Outside the panel{% endif %}{% if show %}</ui-panel>{% endif %}"
    ));
}

#[test]
fn matching_for_arms_leave_one_panel() {
    assert_no_diagnostics(concat!(
        "{% for item in [1] %}<ui-panel>{% else %}<ui-panel>{% endfor %}",
        "<b slot='title'>Title</b></ui-panel><p>Sibling</p>"
    ));
}

#[test]
fn a_set_block_checks_markup_without_the_outer_panel_as_parent() {
    assert_no_diagnostics(concat!(
        "<ui-panel>{% set saved %}<p>Captured</p>{% endset %}",
        "<b slot='title'>Title</b></ui-panel>{{ saved }}"
    ));
}

#[test]
fn a_macro_checks_markup_without_the_panel_at_definition_as_parent() {
    assert_no_diagnostics(concat!(
        "<ui-panel>{% macro saved() %}<p>Captured</p>{% endmacro %}",
        "<b slot='title'>Title</b></ui-panel>{{ saved() }}"
    ));
}

#[test]
fn a_call_block_checks_its_body_without_the_outer_panel_as_parent() {
    assert_no_diagnostics(concat!(
        "{% macro discard() %}{% endmacro %}",
        "<ui-panel>{% call discard() %}<p>Discarded</p>{% endcall %}",
        "<b slot='title'>Title</b></ui-panel>"
    ));
}

#[test]
fn a_filter_block_checks_captured_markup_without_the_outer_panel_as_parent() {
    assert_no_diagnostics(concat!(
        "<ui-panel>{% filter replace('<p>Discarded</p>', '') %}<p>Discarded</p>{% endfilter %}",
        "<b slot='title'>Title</b></ui-panel>"
    ));
}

#[test]
fn matching_table_arms_leave_no_table_after_the_shared_end_tag() {
    assert_no_diagnostics(concat!(
        "{% if true %}<table>{% else %}<table>{% endif %}",
        "<tr><td>Cell</td></tr></table><ui-panel></ui-panel>"
    ));
}

#[test]
fn a_computed_cell_can_hold_a_component_without_a_table_warning() {
    assert_no_diagnostics(concat!(
        "{% set cell = 'td' %}<table><tr><{{ cell }}>",
        "<ui-panel></ui-panel></{{ cell }}></tr></table>"
    ));
}

#[test]
fn discovery_reads_literal_html_names_and_viewports_without_template_comments() {
    assert_no_diagnostics(concat!(
        "<ui-{# note #}panel><b sl{# note #}ot='tit{# note #}le'>Title</b></ui-panel>",
        "<p mokly-viewport=mob{# note #}ile>Small</p>"
    ));
}

#[test]
fn discovery_reads_trimmed_viewports_without_dropped_whitespace() {
    assert_no_diagnostics("<p mokly-viewport='mobile {#- note #}'>Small</p>");
}

#[test]
fn comments_inside_slot_names_keep_the_declared_slot() {
    assert_no_diagnostics("<ui-panel><p sl{# note #}ot='tit{# note #}le'>Title</p></ui-panel>");
}

#[test]
fn discovery_leaves_a_path_unread_when_a_printed_name_can_be_reserved() {
    assert_no_diagnostics("<ui-panel {{ 'to' }}='$missing'></ui-panel>");
}

#[test]
fn a_branch_can_continue_a_tag_name() {
    assert_no_diagnostics(concat!(
        "<ui-{% if true %}panel{% else %}other{% endif %}>",
        "<p slot=title>Title</p></ui-panel>"
    ));
}

#[test]
fn a_print_can_supply_the_slot_attribute_name() {
    assert_no_diagnostics("<ui-panel><p {{ 'slot' }}='title'>Title</p></ui-panel>");
}

#[test]
fn a_print_can_supply_the_slot_placeholder_name() {
    let prepared = memory::prepare(&json!({"files": {
        "specs/panel.component.html": concat!(
            "---\ntitle: Panel\nelement: ui-panel\n",
            "propSchema: {type: object, additionalProperties: false, properties: {}}\n",
            "slots: [title]\n---\n",
            "<slot {{ 'name' }}='title'></slot>"
        ),
    }}))
    .unwrap_or_else(|error| panic!("A printed name leaves the slot unresolved: {error}"));
    assert!(prepared.warnings.is_empty(), "{:?}", prepared.warnings);
}
