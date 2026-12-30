//! Canonical module and resolution records for full and folder render graphs.

use std::collections::{BTreeMap, BTreeSet, btree_map::Entry};

use mokly_catalogue::render_sources::JavaScriptGeneration;
use mokly_model::material::digest;
use serde_json::to_vec;

use crate::render_closure::{Records, chain};

/// Encode every module and resolution record once, including explicit missing imports.
/// The record of a module holds the bytes of the stylesheets that it imports for a value,
/// and its chain holds the resolution files that select the imports inside them.
pub(crate) fn module_records<'a>(
    graph: &'a BTreeMap<String, Vec<String>>,
    value_imports: &BTreeMap<String, BTreeSet<String>>,
    module_digests: &BTreeMap<String, Option<String>>,
    class_map_digests: &BTreeMap<String, String>,
    preview_stylesheet_digests: &BTreeMap<String, String>,
    resolution_digests: &'a BTreeMap<String, String>,
) -> serde_json::Result<Records<'a>> {
    let mut modules = BTreeMap::new();
    for (path, imports) in graph {
        let class_map = class_map_digests.get(path);
        let content = if class_map.is_some() || path.ends_with(".module.css") {
            class_map
        } else if path.ends_with(".css") {
            None
        } else {
            module_digests.get(path).and_then(Option::as_ref)
        };
        let fields = (path, imports, content);
        let mut encoded = if let Some(styles) = preview_stylesheet_digests.get(path) {
            to_vec(&(fields, styles))?
        } else {
            to_vec(&fields)?
        };
        if let Some(values) = value_imports.get(path) {
            let values: Vec<_> = values
                .iter()
                .map(|value| (value, module_digests.get(value)))
                .collect();
            encoded.extend(to_vec(&values)?);
        }
        let record = digest(&encoded);
        modules.insert(path.as_str(), to_vec(&(path, Some(record)))?);
    }
    for path in graph.values().flatten() {
        if let Entry::Vacant(entry) = modules.entry(path.as_str()) {
            entry.insert(to_vec(&(path, Option::<&str>::None))?);
        }
    }
    let resolution = resolution_digests
        .iter()
        .map(|(name, value)| Ok((name.as_str(), to_vec(&(name, value))?)))
        .collect::<serde_json::Result<_>>()?;
    let chains = graph
        .keys()
        .map(|path| {
            let values = value_imports.get(path).into_iter().flatten();
            let mut chains = chain(path);
            chains.extend(values.flat_map(|value| chain(value)));
            (path.as_str(), chains)
        })
        .collect();
    Ok(Records {
        modules,
        resolution,
        chains,
        bindings: BTreeMap::new(),
    })
}

/// The names that lead a template import through a link join the records of the importing module.
/// Only a generation with such a name has these records, so each other key stays.
pub(crate) fn record_linked_names<'a>(
    records: &mut Records<'a>,
    generation: &'a JavaScriptGeneration,
) -> serde_json::Result<()> {
    for (path, names) in &generation.linked_names {
        let names = names.iter();
        let names = names.map(|(name, file)| to_vec(&("linked", path, name, file)));
        let names = names.collect::<serde_json::Result<_>>()?;
        records.bindings.insert(path, names);
    }
    Ok(())
}

/// A non-React runtime manifest enters a key only through a consumed module chain.
pub(crate) fn runtime_manifest(generation: &JavaScriptGeneration, name: &str) -> bool {
    name.strip_suffix("/package.json").is_some_and(|directory| {
        generation
            .runtime_packages
            .iter()
            .filter(|package| package.as_str() != "react")
            .any(|package| {
                directory
                    .strip_suffix(package.as_str())
                    .is_some_and(dependency_root)
            })
    })
}

fn dependency_root(prefix: &str) -> bool {
    prefix.ends_with("node_modules/")
        || prefix
            .strip_suffix('/')
            .and_then(|prefix| prefix.rsplit_once("node_modules/.mokly-roots/"))
            .is_some_and(|(_, index)| !index.is_empty() && !index.contains('/'))
}
