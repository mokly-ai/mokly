//! Authored value paths and their generated MiniJinja expressions.

use std::fmt::Write;

use minijinja::machinery::ast::Expr;
use minijinja::machinery::parse_expr;
use minijinja::{Error, ErrorKind};

use crate::control_attributes::{CONDITION, is_control_attribute};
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
    name.eq_ignore_ascii_case(CONDITION.as_str())
}

pub(crate) fn reads_path(name: &str) -> bool {
    is_condition(name) || !is_control_attribute(name)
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

/// A root that MiniJinja does not parse as a variable can only name a prop.
pub(crate) fn needs_explicit_lookup(root: &str) -> bool {
    !parse_expr(root).is_ok_and(|expr| matches!(expr, Expr::Var(var) if var.id == root))
}

/// Use ordinary lookup for roots that can be local variables.
pub(crate) fn expression(path: &str, private: &str) -> String {
    let mut keys = path.split('.');
    let root = keys.next().unwrap_or_default();
    let mut expression = if needs_explicit_lookup(root) {
        format!("{private}.props[\"{root}\"]")
    } else {
        root.to_owned()
    };
    for key in keys {
        let _ = write!(expression, "[\"{key}\"]");
    }
    expression
}
