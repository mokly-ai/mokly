//! One-level saved variants and metadata inheritance.

use std::collections::BTreeSet;

use mokly_model::axes::EntryKind;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use serde_json::Value;

use crate::diagnostic::{Code, Issue};
use crate::input::{ParsedEntry, VariantInput};
use crate::parsing::{issue, valid_tag};

pub(crate) fn parse(
    parsed: &ParsedEntry,
    kind: EntryKind,
    file: &str,
    parent: &str,
) -> Vec<Result<VariantInput, Issue>> {
    parsed
        .input
        .variants
        .iter()
        .enumerate()
        .map(|(index, value)| variant(value, index, parsed, kind, file, parent))
        .collect()
}

fn variant(
    value: &Value,
    index: usize,
    parsed: &ParsedEntry,
    kind: EntryKind,
    file: &str,
    parent: &str,
) -> Result<VariantInput, Issue> {
    let slug = value.get("slug").and_then(Value::as_str).unwrap_or("");
    let path = format!("{parent}/{slug}");
    let failure = |field: &str, code: Code, message: MessageText| {
        issue(
            &parsed.document,
            file,
            &format!("variants/{index}/{field}"),
            code,
            message,
        )
    };
    let Some(object) = value.as_object() else {
        return Err(failure(
            "",
            Code::HtmlFrontMatter,
            MessageText::from(fixed!("variant must be an object")),
        ));
    };
    if object.contains_key("variants") {
        return Err(failure(
            "variants",
            Code::InvalidVariants,
            MessageText::from(fixed!("a variant cannot declare variants")),
        ));
    }
    for key in object.keys() {
        let common = matches!(
            key.as_str(),
            "slug" | "title" | "description" | "tags" | "movedFrom" | "props"
        );
        let specific = if kind == EntryKind::Screen {
            matches!(
                key.as_str(),
                "colorSchemes" | "address" | "rationale" | "relatedDocs" | "useCasePaths"
            )
        } else {
            key == "slots"
        };
        if !common && !specific {
            return Err(failure(
                key,
                Code::InvalidField,
                MessageText::new()
                    .input(&path)
                    .fixed(fixed!(": unknown field "))
                    .input(key),
            ));
        }
    }
    for key in [
        fixed!("description"),
        fixed!("movedFrom"),
        fixed!("address"),
        fixed!("rationale"),
    ] {
        if object
            .get(key.as_str())
            .is_some_and(|value| !value.is_string())
        {
            return Err(failure(
                key.as_str(),
                Code::HtmlFrontMatter,
                MessageText::from(key).fixed(fixed!(" must be a string")),
            ));
        }
    }
    for key in [
        fixed!("tags"),
        fixed!("colorSchemes"),
        fixed!("relatedDocs"),
        fixed!("useCasePaths"),
    ] {
        if object.get(key.as_str()).is_some_and(|value| {
            !value
                .as_array()
                .is_some_and(|items| items.iter().all(Value::is_string))
        }) {
            return Err(failure(
                key.as_str(),
                Code::HtmlFrontMatter,
                MessageText::from(key).fixed(fixed!(" must be an array of strings")),
            ));
        }
    }
    for key in [fixed!("slug"), fixed!("title")] {
        if !object.get(key.as_str()).is_some_and(Value::is_string) {
            return Err(failure(
                key.as_str(),
                Code::HtmlFrontMatter,
                MessageText::from(key).fixed(fixed!(" must be a string")),
            ));
        }
    }
    if kind == EntryKind::Component && !object.contains_key("props") {
        return Err(failure(
            "props",
            Code::HtmlFrontMatter,
            MessageText::from(fixed!("props is required for a component variant")),
        ));
    }
    if object.get("props").is_some_and(|value| !value.is_object()) {
        return Err(failure(
            "props",
            Code::HtmlFrontMatter,
            MessageText::from(fixed!("props must be an object")),
        ));
    }
    if object
        .get("colorSchemes")
        .and_then(Value::as_array)
        .is_some_and(|schemes| {
            schemes
                .iter()
                .any(|scheme| !matches!(scheme.as_str(), Some("light" | "dark")))
        })
    {
        return Err(failure(
            "colorSchemes",
            Code::HtmlFrontMatter,
            MessageText::from(fixed!("colorSchemes must contain only light or dark")),
        ));
    }
    if let Some(slots) = object.get("slots") {
        let Some(slots) = slots.as_object() else {
            return Err(failure(
                "slots",
                Code::HtmlFrontMatter,
                MessageText::from(fixed!("slots must be an object")),
            ));
        };
        for (name, value) in slots {
            if !value.is_string() {
                return Err(failure(
                    &format!("slots/{name}"),
                    Code::HtmlFrontMatter,
                    MessageText::from(fixed!("slot "))
                        .input(name)
                        .fixed(fixed!(" must be a string")),
                ));
            }
        }
    }
    let variant: VariantInput = match serde_json::from_value(value.clone()) {
        Ok(variant) => variant,
        Err(error) => {
            return Err(failure(
                "",
                Code::HtmlFrontMatter,
                MessageText::new()
                    .input(&path)
                    .fixed(fixed!(": "))
                    .input(error),
            ));
        }
    };
    let mut seen = BTreeSet::new();
    if variant.title.is_empty() || variant.title != variant.title.trim() {
        return Err(failure(
            "title",
            Code::HtmlFrontMatter,
            MessageText::from(fixed!(
                "title must be a nonempty string without leading or trailing whitespace"
            )),
        ));
    }
    if variant
        .tags
        .iter()
        .flatten()
        .any(|tag| !valid_tag(tag) || !seen.insert(tag))
    {
        return Err(failure(
            "tags",
            Code::HtmlFrontMatter,
            MessageText::from(fixed!(
                "tags must be an array of unique lowercase kebab-case tags"
            )),
        ));
    }
    Ok(variant)
}
