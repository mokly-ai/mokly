//! Identify rule changes limited to custom declarations and report their changed names.

use std::collections::{BTreeMap, BTreeSet};

use crate::rule_syntax::parts;
use crate::rules::{Rule, RuleChange};
use crate::token_references::declared_value;

pub(crate) fn names(change: &RuleChange) -> Option<Vec<String>> {
    let before = change.before.as_ref();
    let after = change.after.as_ref();
    if !change.custom_changed() || change.references_changed() {
        return None;
    }
    if let (Some(before), Some(after)) = (before, after)
        && (before.selectors != after.selectors
            || before.conditions != after.conditions
            || before.at_rule != after.at_rule)
    {
        return None;
    }
    if non_custom(before)? != non_custom(after)? {
        return None;
    }
    let before = custom_values(before);
    let after = custom_values(after);
    let names: BTreeSet<_> = before.keys().chain(after.keys()).collect();
    Some(
        names
            .into_iter()
            .filter(|name| before.get(*name) != after.get(*name))
            .cloned()
            .collect(),
    )
}

fn non_custom(rule: Option<&Rule>) -> Option<Vec<&str>> {
    let declarations = rule.map_or("", |rule| rule.declarations.as_str());
    Some(
        parts(declarations)
            .ok()?
            .into_iter()
            .map(|part| part.prelude)
            .filter(|declaration| !declaration.starts_with("--"))
            .collect(),
    )
}

fn custom_values(rule: Option<&Rule>) -> BTreeMap<String, Vec<&str>> {
    let mut values: BTreeMap<_, Vec<_>> = BTreeMap::new();
    for (name, value) in rule
        .into_iter()
        .flat_map(|rule| &rule.custom)
        .filter_map(|text| declared_value(text))
    {
        values.entry(name).or_default().push(value);
    }
    values
}
