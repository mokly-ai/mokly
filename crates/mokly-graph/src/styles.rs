//! Configured stylesheet roots and the compiled stylesheet rules of each part.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::OnceLock;

use globset::{GlobBuilder, GlobMatcher};
use mokly_catalogue::config_compiler::CompilerName;
use mokly_catalogue::config_types::{ResolvedConfig, StylesheetRule};
use mokly_css::names::ModuleNames;
use mokly_css::types::{Bundle, StylesheetRoot, ViteStylesheetFolder};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::delivery_inputs::{DeclaredStylesheets, DeliveryInputs};
use crate::error::{GraphError, Result, invalid};
use crate::stylesheet_routes::StylesheetRoutes;
use crate::types::ResourcePlan;

pub(crate) fn register_modules(
    config: &ResolvedConfig,
    names: &mut ModuleNames,
    bundle: &Bundle,
) -> Result<()> {
    match config.compiler() {
        CompilerName::Mokly => names
            .register(&bundle.css_modules)
            .map_err(|source| GraphError::Css { source }),
        CompilerName::Vite => Ok(()),
    }
}

/// Compiled stylesheet `match` globs of each part and registered routes for one
/// generation. `literal_separator` keeps `*` and `?` inside one path segment. Backslash
/// escaping is off on every platform, because globset turns it on by default only where
/// `\` is not a path separator, so the same pattern would match differently on Windows.
pub(crate) struct Matchers {
    parts: Vec<Vec<GlobMatcher>>,
    routes: OnceLock<StylesheetRoutes>,
}

impl Matchers {
    pub(crate) fn new(config: &ResolvedConfig) -> Result<Self> {
        let parts = (0..config.part_count())
            .map(|part| {
                config
                    .part_stylesheets(part)
                    .iter()
                    .map(matcher)
                    .collect::<Result<Vec<_>>>()
            })
            .collect::<Result<Vec<_>>>()?;
        Ok(Self {
            parts,
            routes: OnceLock::new(),
        })
    }

    /// The first rule of a part whose `match` matches the catalogue route of an
    /// entry path. The rules of other parts never apply.
    pub(crate) fn rule<'a>(
        &self,
        config: &'a ResolvedConfig,
        part: usize,
        path: &str,
    ) -> Option<&'a StylesheetRule> {
        let route = format!("{path}/index.html");
        config
            .part_stylesheets(part)
            .iter()
            .zip(self.parts.get(part)?)
            .find_map(|(rule, glob)| glob.is_match(&route).then_some(rule))
    }

    pub(crate) fn routes(
        &self,
        inputs: &DeliveryInputs,
        resources: &BTreeMap<String, ResourcePlan>,
    ) -> &StylesheetRoutes {
        self.routes
            .get_or_init(|| StylesheetRoutes::registered(resources, &inputs.renderer_links.parts))
    }
}

/// Collect one root per local configured stylesheet, declared component stylesheet,
/// and module CSS root. A declared file becomes a stylesheet node like a configured
/// one: an edit changes the node's input key, and changed delivered CSS changes the
/// keys of the views that link it. Local values without a repository path are skipped;
/// loading and declaration validation reject them for normal inputs.
pub(crate) fn roots(config: &ResolvedConfig, inputs: &DeliveryInputs) -> Vec<StylesheetRoot> {
    let mut roots: BTreeMap<_, _> = local_roots(config, &inputs.component_stylesheets)
        .into_iter()
        .map(|(path, root)| ((path, None), root))
        .collect();
    for root in &inputs.stylesheet_roots {
        let prefix = root
            .vite_folder
            .as_ref()
            .and_then(ViteStylesheetFolder::route_prefix);
        roots
            .entry((root.path.clone(), prefix.cloned()))
            .or_insert_with(|| root.clone());
    }
    roots.into_values().collect()
}

/// The standalone stylesheet roots that the rules of every part or the components
/// declare. A configured path resolves from the base folder of its rule's part. Each
/// declared path is a repository path, resolved from the base folder of its
/// component's part. The parts that name a root in their rules or have a component
/// that declares it link the root. The PostCSS module of their owner part transforms
/// it, or under the Vite adapter the setup of that part.
pub fn local_roots(
    config: &ResolvedConfig,
    component_stylesheets: &BTreeMap<String, DeclaredStylesheets>,
) -> BTreeMap<String, StylesheetRoot> {
    let mut linking = BTreeMap::<String, BTreeSet<usize>>::new();
    for part in 0..config.part_count() {
        for rule in config.part_stylesheets(part) {
            for path in rule
                .stylesheets
                .iter()
                .chain(rule.light_stylesheets.iter().flatten())
                .chain(rule.dark_stylesheets.iter().flatten())
            {
                if external(path) || path.starts_with('$') {
                    continue;
                }
                if let Some(logical) = config.part_repository_path(part, path) {
                    linking.entry(logical).or_default().insert(part);
                }
            }
        }
    }
    for declared in component_stylesheets.values() {
        for path in &declared.paths {
            linking
                .entry(path.clone())
                .or_default()
                .insert(declared.part);
        }
    }
    let vite = match config.compiler() {
        CompilerName::Mokly => false,
        CompilerName::Vite => true,
    };
    linking
        .into_iter()
        .map(|(path, parts)| {
            let owner = config.owner_part(&path, &parts);
            let root = StylesheetRoot {
                path: path.clone(),
                stylesheets: vec![path.clone()],
                excluded: Default::default(),
                vite_folder: owner.filter(|_| vite).map(ViteStylesheetFolder::Part),
                local_css: true,
                postcss: owner.and_then(|part| config.part_postcss(part).map(str::to_owned)),
            };
            (path, root)
        })
        .collect()
}

/// Whether a configured stylesheet value is an HTTP(S) URL, which Mokly links unchanged.
pub(crate) fn external(value: &str) -> bool {
    value.starts_with("http://") || value.starts_with("https://")
}

/// Compile the `match` glob of one stylesheet rule.
fn matcher(rule: &StylesheetRule) -> Result<GlobMatcher> {
    match GlobBuilder::new(&rule.r#match)
        .literal_separator(true)
        .backslash_escape(false)
        .build()
    {
        Ok(glob) => Ok(glob.compile_matcher()),
        Err(source) => Err(invalid(
            &rule.r#match,
            MessageText::from(fixed!("invalid stylesheet match: ")).input(source),
        )),
    }
}
