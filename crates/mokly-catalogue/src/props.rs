//! One schema compilation and one validation per complete props set.

use std::collections::BTreeSet;

use mokly_model::axes::ColorScheme;
use mokly_model::catalogue::SourceLocation;
use mokly_model::data::Props;
use mokly_model::diagnostic::{AuthoringKind, Context};
use mokly_model::error::ModelError;
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::prop_schema::PropSchema;
use mokly_model::validation::PropValidator;
use mokly_template::control_attributes::{INSTANCE_PROP, is_control_attribute, is_control_prop};
use serde_json::Value;

use crate::diagnostic::{Code, Issue};
use crate::input::ParsedEntry;
use crate::parsing::issue;
use crate::template_types::RegisteredElement;

impl RegisteredElement {
    /// Whether composition reads this attribute as a Mokly control.
    pub fn is_control_attribute(name: &str) -> bool {
        is_control_attribute(name)
    }
}

pub(crate) fn compile(
    schema: &Value,
    parsed: &ParsedEntry,
    source: &SourceLocation,
) -> Result<PropValidator, Issue> {
    let context = Context {
        entry: source.path.clone(),
        variant: None,
        kind: if source.export.is_some() {
            AuthoringKind::JavaScript
        } else {
            AuthoringKind::Html
        },
    };
    match PropValidator::compile(schema, &context) {
        Ok(validator) => Ok(validator),
        Err(error) => Err(from_model(error, parsed, source, "propSchema", None)),
    }
}

pub(crate) fn validate(
    validator: &PropValidator,
    props: &Props,
    variant: Option<(&str, usize)>,
    parsed: &ParsedEntry,
    source: &SourceLocation,
) -> Result<(), Issue> {
    let context = Context {
        entry: source.path.clone(),
        variant: variant.map(|(slug, _)| slug.into()),
        kind: if source.export.is_some() {
            AuthoringKind::JavaScript
        } else {
            AuthoringKind::Html
        },
    };
    let value = serde_json::to_value(props).expect("props contain only JSON data and string keys");
    match validator.validate(&value, &context) {
        Ok(()) => Ok(()),
        Err(error) => Err(from_model(error, parsed, source, "props", variant)),
    }
}

fn from_model(
    error: ModelError,
    parsed: &ParsedEntry,
    source: &SourceLocation,
    field: &str,
    variant: Option<(&str, usize)>,
) -> Issue {
    match error {
        ModelError::Schema(diagnostic) | ModelError::Props(diagnostic) => {
            let code = if field == "propSchema" {
                if source.export.is_some() {
                    Code::ComponentSchema
                } else {
                    Code::HtmlFrontMatter
                }
            } else {
                if source.export.is_some() {
                    Code::ComponentProps
                } else {
                    Code::HtmlAttribute
                }
            };
            let prefix = variant.map_or_else(MessageText::new, |(slug, _)| {
                MessageText::from(fixed!("variant "))
                    .input(slug)
                    .fixed(fixed!(" "))
            });
            let pointer = if let Some((_, index)) = variant {
                format!("variants/{index}/{field}{}", diagnostic.path)
            } else {
                format!("{field}{}", diagnostic.path)
            };
            issue(
                &parsed.document,
                &source.path,
                &pointer,
                code,
                prefix
                    .fixed(fixed!("at \""))
                    .escaped_input(&diagnostic.path, Escape::Debug)
                    .fixed(fixed!("\": "))
                    .append(diagnostic.message),
            )
        }
        ModelError::Internal(error) => {
            Issue::new(Code::HtmlFrontMatter, error.text()).at(source.clone())
        }
    }
}

pub(crate) fn schemes(
    input: Option<&[ColorScheme]>,
    inherited: &[ColorScheme],
    source: &SourceLocation,
) -> Result<Vec<ColorScheme>, Issue> {
    let mut schemes = input.unwrap_or(inherited).to_vec();
    let mut seen = BTreeSet::new();
    if schemes.is_empty()
        || !schemes.contains(&ColorScheme::Light)
        || schemes
            .iter()
            .any(|scheme| !seen.insert(*scheme) || !inherited.contains(scheme))
    {
        return Err(Issue::new(
            Code::HtmlFrontMatter,
            fixed!("colorSchemes must be a nonempty unique subset including light"),
        )
        .at(source.clone()));
    }
    schemes.sort();
    Ok(schemes)
}

pub(crate) fn declarations(
    schema: &PropSchema,
    slots: &[String],
    component: bool,
    parsed: &ParsedEntry,
    source: &SourceLocation,
) -> Result<(), Issue> {
    let properties = schema.properties.as_ref();
    let mut seen = BTreeSet::new();
    for name in properties.into_iter().flat_map(|props| props.keys()) {
        let field = if parsed.input.prop_schema.is_some() {
            format!("propSchema/properties/{name}")
        } else {
            format!("props/{name}")
        };
        if source.export.is_none() && !prop_name(name) {
            return Err(issue(
                &parsed.document,
                &source.path,
                &field,
                Code::HtmlFrontMatter,
                MessageText::from(fixed!("invalid prop name ")).input(name),
            ));
        }
        let reserved_input = component
            && matches!(
                name.as_str(),
                INSTANCE_PROP | "key" | "ref" | "__moklySource" | "__moklyKey"
            );
        if reserved_input || component && parsed.input.element.is_some() && is_control_prop(name) {
            return Err(issue(
                &parsed.document,
                &source.path,
                &field,
                if source.export.is_some() {
                    if reserved_input {
                        Code::ComponentSlots
                    } else {
                        Code::ComponentElement
                    }
                } else {
                    Code::HtmlAttribute
                },
                MessageText::from(fixed!("reserved prop name ")).input(name),
            ));
        }
    }
    for name in slots {
        if source.export.is_none() && !prop_name(name)
            || !seen.insert(name)
            || properties.is_some_and(|props| props.contains_key(name))
            || matches!(
                name.as_str(),
                INSTANCE_PROP | "key" | "ref" | "__moklySource" | "__moklyKey"
            )
        {
            return Err(issue(
                &parsed.document,
                &source.path,
                "slots",
                if source.export.is_some() {
                    Code::ComponentSlots
                } else {
                    Code::HtmlSlot
                },
                MessageText::from(fixed!("invalid or conflicting slot name ")).input(name),
            ));
        }
    }
    Ok(())
}

fn prop_name(name: &str) -> bool {
    name.bytes()
        .next()
        .is_some_and(|first| first.is_ascii_alphabetic())
        && name
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-'))
}
