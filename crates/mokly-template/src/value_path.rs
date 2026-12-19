//! Authored value paths and their generated MiniJinja expressions.

use std::collections::BTreeSet;

use minijinja::machinery::ast::Expr;
use minijinja::machinery::parse_expr;
use minijinja::{Error, ErrorKind, Value};
use mokly_model::prop_schema::{JsonType, PropSchema, Types};

use crate::analysis::{FreeName, NameUse};
use crate::control_attributes::{CONDITION, is_control_attribute};
use crate::error::TemplateError;

#[derive(Clone, Copy)]
pub(crate) enum PathKind {
    Prop,
    Condition,
    ComputedName,
}

impl From<PathKind> for NameUse {
    fn from(kind: PathKind) -> Self {
        match kind {
            PathKind::Prop => Self::ComponentValue,
            PathKind::Condition => Self::Condition,
            PathKind::ComputedName => Self::ComputedAttributeValue,
        }
    }
}

pub(crate) fn path(value: &str) -> Option<&str> {
    let path = value.strip_prefix('$')?;
    is_path(path).then_some(path)
}

pub(crate) fn is_path(path: &str) -> bool {
    let mut parts = path.split('.');
    parts.next().is_some_and(is_prop_name)
        && parts.all(|key| !key.is_empty() && !key.chars().any(char::is_whitespace))
}

fn is_prop_name(name: &str) -> bool {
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

pub(crate) fn value_paths(
    free_names: &[FreeName],
    schema: &PropSchema,
    reject_props: bool,
) -> Result<BTreeSet<usize>, TemplateError> {
    let mut non_boolean_paths = BTreeSet::new();
    for name in free_names {
        let Some(usage) = name.checked_usage(schema) else {
            continue;
        };
        match usage {
            NameUse::ComponentValue | NameUse::Condition | NameUse::ComputedAttributeValue => {
                match check_value_path(name, schema, usage) {
                    Ok(false) if usage == NameUse::ComputedAttributeValue => {
                        non_boolean_paths.insert(name.site);
                    }
                    Err(error) if reject_props => return Err(error),
                    _ => {}
                }
            }
            _ => {}
        }
    }
    Ok(non_boolean_paths)
}

fn check_value_path(
    name: &FreeName,
    schema: &PropSchema,
    usage: NameUse,
) -> Result<bool, TemplateError> {
    let Some(schemas) = name.schema_at(schema) else {
        return Err(TemplateError::Props {
            offset: Some(name.site),
            source: Error::new(
                ErrorKind::UndefinedError,
                format!("undeclared prop reference {}", name.path.join(".")),
            ),
        });
    };
    let boolean = schemas
        .iter()
        .all(|schema| matches!(schema.types, Some(Types::Single(JsonType::Boolean))));
    if usage == NameUse::Condition && !boolean {
        return Err(TemplateError::Props {
            offset: Some(name.site),
            source: Error::new(
                ErrorKind::NonPrimitive,
                "mokly-if prop path must have a boolean schema",
            ),
        });
    }
    Ok(boolean)
}

/// A root that MiniJinja does not parse as a variable can only name a prop.
pub(crate) fn needs_explicit_lookup(root: &str) -> bool {
    !parse_expr(root).is_ok_and(|expr| matches!(expr, Expr::Var(var) if var.id == root))
}

/// The private function used for lowered paths.
pub(crate) const READ_PATH: &str = "read_path";

/// Use ordinary lookup for roots that can be local variables.
pub(crate) fn expression(path: &str, private: &str) -> String {
    let (root, keys) = path.split_once('.').unwrap_or((path, ""));
    if needs_explicit_lookup(root) {
        format!("{private}.{READ_PATH}({private}.props, {})", quoted(path))
    } else if keys.is_empty() {
        root.to_owned()
    } else {
        format!("{private}.{READ_PATH}({root}, {})", quoted(keys))
    }
}

/// Read each lowered key with the same hook as a dot read.
pub(crate) fn read(value: &Value, path: &str) -> Result<Value, Error> {
    path.split('.')
        .try_fold(value.clone(), |value, key| value.get_attr(key))
}

/// Quote a string in generated MiniJinja source.
pub(crate) fn quoted(text: &str) -> String {
    let text = text.replace('\\', "\\\\").replace('"', "\\\"");
    format!("\"{text}\"")
}
