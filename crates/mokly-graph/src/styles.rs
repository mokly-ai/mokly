//! Configured stylesheet roots and ordered view-specific links.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::OnceLock;

use globset::{GlobBuilder, GlobMatcher};
use mokly_catalogue::config_compiler::CompilerName;
use mokly_catalogue::config_types::{ResolvedConfig, StylesheetRule};
use mokly_css::names::ModuleNames;
use mokly_css::types::{Bundle, StylesheetRoot, ViteStylesheetFolder};
use mokly_html::tree;
use mokly_html::tree::Node;
use mokly_model::axes::ColorScheme;
use mokly_model::routes;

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
    fn rule<'a>(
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
        config: &ResolvedConfig,
        resources: &BTreeMap<String, ResourcePlan>,
    ) -> &StylesheetRoutes {
        self.routes
            .get_or_init(|| StylesheetRoutes::registered(resources, &config.modules.renderers))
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
            .entry((root.path.clone(), prefix.map(str::to_owned)))
            .or_insert_with(|| root.clone());
    }
    roots.into_values().collect()
}

/// The standalone stylesheet roots that the rules of every part or the components
/// declare. A configured path resolves from the base folder of its rule's part. Each
/// declared path is a repository path, resolved from the base folder of its
/// component's part. The parts that name a root in their rules or have a component
/// that declares it link the root, and the PostCSS module of their owner part
/// transforms it.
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
    linking
        .into_iter()
        .map(|(path, parts)| {
            let postcss = config.owner_postcss(&path, &parts);
            let root = StylesheetRoot {
                path: path.clone(),
                stylesheets: vec![path.clone()],
                excluded: Default::default(),
                vite_folder: None,
                local_css: true,
                postcss,
            };
            (path, root)
        })
        .collect()
}

pub(crate) struct LinkInput<'a> {
    pub(crate) matchers: &'a Matchers,
    pub(crate) config: &'a ResolvedConfig,
    /// The part of the entry, whose rules alone apply to the document.
    pub(crate) part: usize,
    pub(crate) path: &'a str,
    pub(crate) route: &'a str,
    pub(crate) scheme: ColorScheme,
    pub(crate) components: &'a [String],
    pub(crate) inputs: &'a DeliveryInputs,
    pub(crate) resources: &'a BTreeMap<String, ResourcePlan>,
}

/// Build ordered stylesheet links from the first matching rule of the entry's part.
/// A configured local value resolves from the base folder of that part, and a declared
/// value is already a repository path, resolved from the base folder of its own
/// component's part. Local values without a repository path are skipped; loading and
/// declaration validation reject them for normal inputs.
pub(crate) fn links<'a>(
    input: &LinkInput<'_>,
    module_links: impl IntoIterator<Item = &'a String>,
) -> Vec<String> {
    let LinkInput {
        matchers,
        config,
        part,
        path,
        route,
        scheme,
        components,
        inputs,
        resources,
    } = input;
    let registered = matchers.routes(config, resources);
    let mut links = Vec::new();
    let rule = matchers.rule(config, *part, path);
    let shared = rule.map_or(&[][..], |rule| rule.stylesheets.as_slice());
    let specific = rule
        .and_then(|rule| match scheme {
            ColorScheme::Light => rule.light_stylesheets.as_deref(),
            ColorScheme::Dark => rule.dark_stylesheets.as_deref(),
        })
        .unwrap_or_default();
    let configured = |path: &String| {
        if external(path) {
            Some(path.clone())
        } else {
            config.part_repository_path(*part, path)
        }
    };
    let configured_paths: Vec<_> = shared
        .iter()
        .chain(specific)
        .filter(|path| !path.starts_with('$'))
        .filter_map(configured)
        .collect();
    let component_paths = || {
        components
            .iter()
            .filter_map(|component| inputs.component_stylesheets.get(component))
            .flat_map(|declared| &declared.paths)
            .filter(|path| !configured_paths.contains(path))
            .cloned()
    };
    let mut ordered = Vec::new();
    let mut marker = false;
    for value in shared {
        if value == "$componentStylesheets" {
            ordered.extend(component_paths());
            marker = true;
        } else {
            ordered.extend(configured(value));
        }
    }
    if !marker {
        ordered.extend(component_paths());
    }
    ordered.extend(specific.iter().filter_map(configured));
    for path in ordered {
        let href = if external(&path) {
            path
        } else if let Some(css) = registered.local.get(&path) {
            routes::relative(route, css)
        } else {
            continue;
        };
        if !links.contains(&href) {
            links.push(href);
        }
    }
    for href in module_links {
        if !links.contains(href) {
            links.push(href.clone());
        }
    }
    links
}

pub(crate) fn install(nodes: &mut [Node], stylesheets: &[String]) {
    let mut pending: Vec<_> = nodes.iter_mut().rev().collect();
    while let Some(node) = pending.pop() {
        if let Node::Element(element) = node {
            if element.name == "head" {
                element.children.retain(|node| !matches!(node, Node::Element(element) if element.name == "link" && element.get("rel") == Some("stylesheet")));
                element.children.extend(stylesheets.iter().map(|href| {
                    tree::element("link", &[("rel", "stylesheet"), ("href", href)], Vec::new())
                }));
            } else {
                pending.extend(element.children.iter_mut().rev());
            }
        }
    }
}

fn external(value: &str) -> bool {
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
            format!("invalid stylesheet match: {source}"),
        )),
    }
}

#[cfg(test)]
#[path = "_tests_/stylesheet_links_tests.rs"]
mod stylesheet_links_tests;
