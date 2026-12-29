//! The whole-bundle key: every render input of one side, without its checkout folder.

use std::collections::{BTreeMap, BTreeSet};

use serde::Serialize;
use serde_json::to_vec;

use crate::key::{NodeKey, NodeKind, key};
use crate::render_inputs::RenderInputs;
use crate::render_module_records::module_records;

/// The inputs of a bundle beside its module records. Every path is a logical name.
#[derive(Serialize)]
struct Bundle<'a> {
    /// Equal content on the head and a base, or on two bases, keeps separate keys.
    side: &'a str,
    program: &'a str,
    environment: &'a str,
    class_maps: &'a str,
    bindings: Vec<(&'a str, &'a str, &'a str)>,
    renderers: &'a BTreeMap<String, String>,
    storybook_folders: &'a BTreeMap<String, String>,
    storybook_previews: &'a BTreeMap<String, Option<String>>,
    root_modules: &'a BTreeMap<String, String>,
    imported_assets: &'a BTreeSet<String>,
}

/// Key a module that no closure can key, from all modules and resolution files of its side.
/// `bundle`, the fingerprint of the live bundle, holds physical paths. It is the key only
/// when no digest proves the program.
pub(crate) fn whole_key(
    inputs: &RenderInputs<'_>,
    bundle: &NodeKey,
) -> serde_json::Result<NodeKey> {
    let generation = inputs.generation;
    let Some(program) = &generation.program_digest else {
        return Ok(bundle.clone());
    };
    let bindings = inputs.bindings.iter().map(|(handle, binding)| {
        (
            handle.as_str(),
            binding.path.as_str(),
            binding.title.as_str(),
        )
    });
    let settings = to_vec(&Bundle {
        side: &generation.side,
        program,
        environment: &generation.environment,
        class_maps: &generation.class_maps_digest,
        bindings: bindings.collect(),
        renderers: inputs.renderers,
        storybook_folders: inputs.storybook_folders,
        storybook_previews: &generation.storybook_previews,
        root_modules: &generation.root_modules,
        imported_assets: &generation.imported_assets,
    })?;
    let records = module_records(
        &generation.modules,
        &generation.value_imports,
        &generation.module_digests,
        &generation.class_map_digests,
        &generation.preview_stylesheet_digests,
        &generation.resolution_digests,
    )?;
    let modules: Vec<u8> = records.modules.into_values().flatten().collect();
    let resolution: Vec<u8> = records.resolution.into_values().flatten().collect();
    Ok(key(
        NodeKind::WholeBundle,
        &[&settings, &modules, &resolution],
    ))
}
