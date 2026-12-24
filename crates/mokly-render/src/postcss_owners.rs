//! The PostCSS module of the owner part of each module stylesheet root.

use std::collections::{BTreeMap, BTreeSet};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::discovery::{SourceFile, SourceKind};

use crate::graph_names::GraphNames;

/// The PostCSS module of the owner part of each entry module, stories file,
/// renderer, and preview root of a generation, and of each CSS Module that no
/// root reaches.
pub(crate) struct PostcssOwners<'a> {
    config: &'a ResolvedConfig,
    /// The module of the owner part of each module root, or none when that part
    /// names no PostCSS module.
    roots: BTreeMap<String, Option<String>>,
}

impl<'a> PostcssOwners<'a> {
    /// An entry module or a stories file belongs to its own part. A renderer
    /// module takes the owner part of the parts that name it, and a preview
    /// module the owner part of the parts whose Storybook folder selects it.
    /// A renderer root or a preview root has its graph name. The configured path of
    /// a renderer decides its owner part. A preview name under `node_modules/` is a
    /// logical name, so the configured Storybook folder decides, which is the folder
    /// of the first linking part when several folders select the module. Each other
    /// preview name is a repository path and decides itself. A renderer root, then a
    /// preview root, takes precedence over an entry root at the same path, as in the
    /// preparation of the roots.
    pub(crate) fn new(
        config: &'a ResolvedConfig,
        files: &[SourceFile],
        names: GraphNames<'_>,
    ) -> Self {
        let mut roots: BTreeMap<_, _> = files
            .iter()
            .filter(|file| matches!(file.kind, SourceKind::Module | SourceKind::Stories))
            .map(|file| {
                let part = config.part_index_for_root(file.root_index);
                (
                    file.path.clone(),
                    config.part_postcss(part).map(str::to_owned),
                )
            })
            .collect();
        let mut previews = BTreeMap::<&str, (String, BTreeSet<usize>)>::new();
        let mut renderers = BTreeMap::<&str, BTreeSet<usize>>::new();
        for part in 0..config.part_count() {
            let folder = config.storybook_folder(part);
            if let Some(Some(preview)) = names.previews.get(&folder) {
                let (_, linking) = previews
                    .entry(preview)
                    .or_insert_with(|| (folder, BTreeSet::new()));
                linking.insert(part);
            }
            if let Some(renderer) = config.part_renderer(part) {
                renderers.entry(renderer).or_default().insert(part);
            }
        }
        for (name, (folder, linking)) in previews {
            let location = if name.starts_with("node_modules/") {
                folder.as_str()
            } else {
                name
            };
            roots.insert(name.to_owned(), config.owner_postcss(location, &linking));
        }
        for (path, linking) in renderers {
            let postcss = config.owner_postcss(path, &linking);
            for name in names.names(path) {
                roots.insert(name.to_owned(), postcss.clone());
            }
        }
        Self { config, roots }
    }

    /// The module of the owner part of a module root.
    pub(crate) fn root(&self, path: &str) -> Option<String> {
        self.roots.get(path).cloned().flatten()
    }

    /// The module of a CSS Module that no root reaches. It takes the owner part
    /// rule with every part as a linking part, so the location of the file
    /// decides, and the first part owns a file that no folder of a part holds.
    pub(crate) fn uncovered(&self, path: &str) -> Option<String> {
        let modules = &self.config.modules.postcss_modules;
        if modules.iter().all(Option::is_none) {
            return None;
        }
        let parts = (0..self.config.part_count()).collect();
        self.config.owner_postcss(path, &parts)
    }
}

#[cfg(test)]
#[path = "_tests_/postcss_owners_tests.rs"]
mod postcss_owners_tests;
