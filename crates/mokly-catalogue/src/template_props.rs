//! Catalogue diagnostics for MiniJinja prop reads and value paths.

use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::prop_schema::{JsonType, PropSchema, Types};
use mokly_template::analysis::{Analysis, FreeName, NameUse};

use crate::diagnostic::{Code, Issue, Warning, json_quoted};
use crate::template_role::TemplateRole;
use crate::template_types::Template;

pub(crate) fn issues(
    analysis: &Analysis,
    template: &Template,
    schema: &PropSchema,
    role: TemplateRole<'_>,
) -> Vec<Issue> {
    let mut issues = Vec::new();
    for name in &analysis.free_names {
        if let Some(message) = reference_issue(schema, name) {
            let location = match name.usage {
                NameUse::Expression | NameUse::Print => role.template_location(template, name.site),
                _ => role.location(template, name.site),
            };
            issues.push(Issue::new(Code::HtmlProps, message).at(location));
        }
    }
    for condition in &analysis.invalid_conditions {
        issues.push(
            Issue::new(Code::HtmlProps, condition_message(&condition.value))
                .at(role.location(template, condition.offset)),
        );
    }
    issues
}

fn reference_issue(schema: &PropSchema, name: &FreeName) -> Option<MessageText> {
    if name.usage == NameUse::Global {
        return None;
    }
    let prop = name.schema_at(schema);
    if name.usage == NameUse::Condition {
        return (!prop.is_some_and(boolean))
            .then(|| condition_message(&format!("${}", name.path.join("."))));
    }
    if let Some(prop) = prop {
        return (name.usage == NameUse::Print && !scalar(prop)).then(|| {
            MessageText::from(fixed!("prop reference "))
                .input(name.path.join("."))
                .fixed(fixed!(" must name a scalar value"))
        });
    }
    Some(MessageText::from(fixed!("undeclared prop reference ")).input(name.path.join(".")))
}

fn condition_message(value: &str) -> MessageText {
    MessageText::from(fixed!("mokly-if "))
        .input(format!("{value:?}"))
        .fixed(fixed!(" must name a declared boolean prop"))
}

fn boolean(schema: &PropSchema) -> bool {
    matches!(schema.types, Some(Types::Single(JsonType::Boolean)))
}

fn scalar(schema: &PropSchema) -> bool {
    match &schema.types {
        Some(Types::Single(kind)) => !matches!(kind, JsonType::Object | JsonType::Array),
        Some(Types::Union(kinds)) => kinds
            .iter()
            .all(|kind| !matches!(kind, JsonType::Object | JsonType::Array)),
        None => schema
            .any_of
            .as_ref()
            .is_none_or(|members| members.iter().all(scalar)),
    }
}

pub(crate) fn unused(
    analysis: &Analysis,
    schema: &PropSchema,
    role: TemplateRole<'_>,
) -> Vec<Warning> {
    schema
        .properties
        .iter()
        .flat_map(|props| props.keys())
        .filter(|name| role.entry_body() && !analysis.read_props.contains(*name))
        .map(|name| Warning {
            code: "html-unused-props",
            subject: role.warning_subject(),
            message: MessageText::from(fixed!("prop "))
                .input(json_quoted(name))
                .fixed(fixed!(" is not read by the body")),
        })
        .collect()
}
