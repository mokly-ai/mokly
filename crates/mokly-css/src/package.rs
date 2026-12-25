//! Decode package stylesheet entrypoints at the external JSON boundary.

use std::cmp::Reverse;
use std::iter;

use serde_json::Value;

use crate::resolution::Resolution;

pub(crate) struct Package {
    pub(crate) mains: Vec<String>,
    pub(crate) exports: Option<Target>,
}

pub(crate) enum Target {
    Path(String),
    Choices(Vec<Target>),
    Conditions(Vec<(String, Target)>),
    Blocked,
}

/// The outcome of one export lookup under the active conditions.
pub(crate) enum Selection {
    File(String),
    /// An active target is `null` or invalid, so no later target applies.
    Blocked,
    Unmatched,
}

impl Package {
    pub(crate) fn parse(bytes: &[u8], settings: &Resolution) -> Option<Self> {
        let value: Value = serde_json::from_slice(bytes).ok()?;
        let fields = if settings.main_fields.is_empty() {
            vec!["style", "main", "module"]
        } else {
            iter::once("style")
                .chain(settings.main_fields.iter().map(String::as_str))
                .collect()
        };
        let mains = fields
            .into_iter()
            .filter_map(|field| value.get(field).and_then(Value::as_str).map(str::to_owned))
            .collect();
        let exports = value
            .get("exports")
            .filter(|exports| !exports.is_null())
            .map(target);
        Some(Self { mains, exports })
    }
}

fn target(value: &Value) -> Target {
    match value {
        Value::String(path) if inside_package(path) => Target::Path(path.clone()),
        Value::Array(choices) => Target::Choices(choices.iter().map(target).collect()),
        Value::Object(conditions) => Target::Conditions(
            conditions
                .iter()
                .map(|(condition, value)| (condition.clone(), target(value)))
                .collect(),
        ),
        _ => Target::Blocked,
    }
}

fn inside_package(path: &str) -> bool {
    path.strip_prefix("./").is_some_and(|rest| {
        rest.split(['/', '\\'])
            .all(|segment| !matches!(segment, "." | ".." | "node_modules"))
    })
}

impl Target {
    pub(crate) fn resolve(&self, subpath: &str, settings: &Resolution) -> Selection {
        match self {
            Self::Path(path) if subpath == "." => Selection::File(path.clone()),
            Self::Path(_) => Selection::Unmatched,
            Self::Choices(choices) => {
                let mut blocked = choices.is_empty();
                for choice in choices {
                    match choice.resolve(subpath, settings) {
                        Selection::Blocked => blocked = true,
                        Selection::Unmatched => {}
                        file => return file,
                    }
                }
                if blocked {
                    Selection::Blocked
                } else {
                    Selection::Unmatched
                }
            }
            Self::Conditions(conditions)
                if conditions.iter().any(|(name, _)| name.starts_with('.')) =>
            {
                if let Some((_, target)) = conditions.iter().find(|(name, _)| name == subpath) {
                    return target.resolve(".", settings);
                }
                let mut patterns: Vec<_> = conditions
                    .iter()
                    .filter_map(|(pattern, target)| {
                        let (prefix, suffix) = pattern.split_once('*')?;
                        let capture = subpath.strip_prefix(prefix)?.strip_suffix(suffix)?;
                        Some((prefix.len(), suffix.len(), capture, target))
                    })
                    .collect();
                patterns.sort_by_key(|(prefix, suffix, _, _)| (Reverse(*prefix), Reverse(*suffix)));
                let Some((_, _, capture, target)) = patterns.first() else {
                    return Selection::Unmatched;
                };
                match target.resolve(".", settings) {
                    Selection::File(path) => Selection::File(path.replace('*', capture)),
                    other => other,
                }
            }
            Self::Conditions(conditions) => conditions
                .iter()
                .filter(|(condition, _)| active(condition, settings))
                .map(
                    |(condition, target)| match target.resolve(subpath, settings) {
                        Selection::Blocked if !blocks(condition, settings) => Selection::Unmatched,
                        selection => selection,
                    },
                )
                .find(|selection| !matches!(selection, Selection::Unmatched))
                .unwrap_or(Selection::Unmatched),
            Self::Blocked => Selection::Blocked,
        }
    }
}

fn active(condition: &str, settings: &Resolution) -> bool {
    condition == "import" || blocks(condition, settings)
}

/// esbuild applies `import` to a stylesheet import only when the consumer configures it.
fn blocks(condition: &str, settings: &Resolution) -> bool {
    matches!(condition, "style" | "default" | "node")
        || match &settings.conditions {
            Some(conditions) => conditions.iter().any(|name| name == condition),
            None => condition == "module",
        }
}
