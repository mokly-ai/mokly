//! Attribute metadata field failures before deserializing recoverable definitions.

use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use serde_json::{Value, json};

use crate::diagnostic::{Code, Issue};
use crate::discovery::SourceKind;
use crate::input::RemovedRationale;
use crate::parsing::issue;
use crate::yaml::Document;
use crate::yaml_value::discard;

pub(crate) fn remove_rationale(value: &mut Value, kind: SourceKind) -> RemovedRationale {
    let entry = take_rationale(value);
    let mut removed = RemovedRationale {
        entry,
        ..RemovedRationale::default()
    };
    if kind == SourceKind::Screen
        && let Some(variants) = value.get_mut("variants").and_then(Value::as_array_mut)
    {
        for (index, variant) in variants.iter_mut().enumerate() {
            if take_rationale(variant) {
                removed.variants.insert(index);
            }
        }
    }
    removed
}

fn take_rationale(value: &mut Value) -> bool {
    let Some(value) = value
        .as_object_mut()
        .and_then(|object| object.shift_remove("rationale"))
    else {
        return false;
    };
    discard(value);
    true
}

pub(crate) fn validate(
    value: &mut Value,
    document: &Document,
    path: &str,
    kind: SourceKind,
) -> Result<Vec<Issue>, Issue> {
    let Some(object) = value.as_object_mut() else {
        return Err(issue(
            document,
            path,
            "",
            Code::HtmlFrontMatter,
            fixed!("front matter must be an object"),
        ));
    };
    for key in object.keys() {
        let common = matches!(
            key.as_str(),
            "title" | "description" | "tags" | "path" | "movedFrom" | "relatedDocs"
        );
        let specific = match kind {
            SourceKind::Screen => matches!(
                key.as_str(),
                "address" | "useCasePaths" | "colorSchemes" | "propSchema" | "props" | "variants"
            ),
            SourceKind::Component => matches!(
                key.as_str(),
                "element" | "colorSchemes" | "propSchema" | "props" | "slots" | "variants"
            ),
            SourceKind::UseCase => key == "steps",
            _ => false,
        };
        if !common && !specific {
            return Err(issue(
                document,
                path,
                key,
                Code::HtmlFrontMatter,
                MessageText::from(fixed!("unknown field ")).input(key),
            ));
        }
    }
    let mut issues = Vec::new();
    for key in [
        fixed!("title"),
        fixed!("description"),
        fixed!("path"),
        fixed!("movedFrom"),
        fixed!("address"),
        fixed!("element"),
    ] {
        if object
            .get(key.as_str())
            .is_some_and(|value| !value.is_string())
        {
            return Err(issue(
                document,
                path,
                key.as_str(),
                Code::HtmlFrontMatter,
                MessageText::from(key).fixed(fixed!(" must be a string")),
            ));
        }
    }
    if !object.contains_key("title") {
        return Err(issue(
            document,
            path,
            "title",
            Code::HtmlFrontMatter,
            fixed!("title is required"),
        ));
    }
    for key in [
        fixed!("tags"),
        fixed!("relatedDocs"),
        fixed!("useCasePaths"),
        fixed!("colorSchemes"),
        fixed!("slots"),
    ] {
        if object.get(key.as_str()).is_some_and(|value| {
            !value
                .as_array()
                .is_some_and(|list| list.iter().all(Value::is_string))
        }) {
            issues.push(issue(
                document,
                path,
                key.as_str(),
                Code::HtmlFrontMatter,
                MessageText::from(key).fixed(fixed!(" must be an array of strings")),
            ));
            if let Some(previous) = object.insert(key.as_str().into(), json!([])) {
                discard(previous);
            }
        }
    }
    for key in [fixed!("props"), fixed!("propSchema")] {
        if object
            .get(key.as_str())
            .is_some_and(|value| !value.is_object())
        {
            issues.push(issue(
                document,
                path,
                key.as_str(),
                Code::HtmlFrontMatter,
                MessageText::from(key).fixed(fixed!(" must be an object")),
            ));
            if let Some(previous) = object.remove(key.as_str()) {
                discard(previous);
            }
        }
    }
    for key in [fixed!("variants"), fixed!("steps")] {
        if object
            .get(key.as_str())
            .is_some_and(|value| !value.is_array())
        {
            issues.push(issue(
                document,
                path,
                key.as_str(),
                Code::HtmlFrontMatter,
                MessageText::from(key).fixed(fixed!(" must be an array")),
            ));
            if let Some(previous) = object.insert(key.as_str().into(), json!([])) {
                discard(previous);
            }
        }
    }
    if kind == SourceKind::Component {
        for required in [fixed!("element"), fixed!("propSchema")] {
            if document.value.get(required.as_str()).is_none() {
                issues.push(issue(
                    document,
                    path,
                    required.as_str(),
                    Code::HtmlFrontMatter,
                    MessageText::from(required).fixed(fixed!(" is required")),
                ));
            }
        }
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
        issues.push(issue(
            document,
            path,
            "colorSchemes",
            Code::HtmlFrontMatter,
            fixed!("colorSchemes must contain only light or dark"),
        ));
        if let Some(previous) = object.remove("colorSchemes") {
            discard(previous);
        }
    }
    if let Some(steps) = object.get_mut("steps").and_then(Value::as_array_mut) {
        let mut valid = Vec::new();
        for (index, step) in steps.iter().enumerate() {
            let prefix = format!("steps/{index}");
            let failure = |field: &str, code, message: MessageText| {
                issue(document, path, &format!("{prefix}/{field}"), code, message)
            };
            let step_number = MessageText::from(fixed!("step #")).input(index + 1);
            let Some(fields) = step.as_object() else {
                issues.push(failure(
                    "",
                    Code::HtmlFrontMatter,
                    step_number.fixed(fixed!(" must be an object")),
                ));
                continue;
            };
            let before = issues.len();
            for field in fields.keys() {
                if !matches!(field.as_str(), "screenPath" | "title" | "description") {
                    issues.push(failure(
                        field,
                        Code::InvalidField,
                        step_number
                            .clone()
                            .fixed(fixed!(": unknown field "))
                            .input(field),
                    ));
                }
            }
            for field in [fixed!("screenPath"), fixed!("title"), fixed!("description")] {
                if fields
                    .get(field.as_str())
                    .map_or(field.as_str() == "screenPath", |value| !value.is_string())
                {
                    let location_field = if fields.contains_key(field.as_str()) {
                        field.as_str()
                    } else {
                        fields.keys().next().map_or("", String::as_str)
                    };
                    issues.push(failure(
                        location_field,
                        Code::HtmlFrontMatter,
                        step_number
                            .clone()
                            .fixed(fixed!(": "))
                            .fixed(field)
                            .fixed(fixed!(" must be a string")),
                    ));
                }
            }
            if issues.len() == before {
                valid.push(step.clone());
            }
        }
        discard(Value::Array(std::mem::replace(steps, valid)));
    }
    Ok(issues)
}
