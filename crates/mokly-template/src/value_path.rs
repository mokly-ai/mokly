//! Authored value paths and their generated MiniJinja expressions.

use std::fmt::Write;

use minijinja::{Error, ErrorKind};

use crate::error::TemplateError;

#[derive(Clone, Copy)]
pub(crate) enum PathKind {
    Prop,
    Condition,
    ComputedName,
}

pub(crate) fn path(value: &str) -> Option<&str> {
    let path = value.strip_prefix('$')?;
    path.split('.').all(is_prop_name).then_some(path)
}

pub(crate) fn is_prop_name(name: &str) -> bool {
    let mut bytes = name.bytes();
    bytes.next().is_some_and(|byte| byte.is_ascii_alphabetic())
        && bytes.all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
}

pub(crate) fn is_condition(name: &str) -> bool {
    name.eq_ignore_ascii_case("mokly-if")
}

pub(crate) fn is_reserved(name: &str) -> bool {
    ["to", "fragment", "slot"]
        .iter()
        .any(|reserved| name.eq_ignore_ascii_case(reserved))
        || name
            .get(..6)
            .is_some_and(|prefix| prefix.eq_ignore_ascii_case("mokly-"))
}

pub(crate) fn reads_path(name: &str) -> bool {
    is_condition(name) || !is_reserved(name)
}

pub(crate) fn condition_error(offset: usize) -> TemplateError {
    TemplateError::Props {
        offset: Some(offset),
        source: Error::new(
            ErrorKind::NonPrimitive,
            "mokly-if must contain a value path",
        ),
    }
}

/// Use ordinary lookup for roots that can be local variables.
pub(crate) fn expression(path: &str, private: &str) -> String {
    let mut keys = path.split('.');
    let root = keys.next().unwrap_or_default();
    let mut expression = if root.contains('-')
        || matches!(root, "true" | "True" | "false" | "False" | "none" | "None")
    {
        format!("{private}.props[\"{root}\"]")
    } else {
        root.to_owned()
    };
    for key in keys {
        let _ = write!(expression, "[\"{key}\"]");
    }
    expression
}
