//! Configured stylesheet roots and ordered view-specific links.

use std::collections::BTreeMap;
use std::sync::OnceLock;

use globset::{GlobBuilder, GlobMatcher};
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_css::names::ModuleNames;
use mokly_css::types::{Bundle, StylesheetRoot, ViteStylesheetFolder};
use mokly_html::tree;
use mokly_html::tree::Node;
use mokly_model::axes::ColorScheme;
use mokly_model::routes;

use crate::delivery_inputs::DeliveryInputs;
use crate::error::{GraphError, Result, invalid};
use crate::stylesheet_routes::StylesheetRoutes;
use crate::types::ResourcePlan;

pub(crate) fn register_modules(
    config: &ResolvedConfig,
    names: &mut ModuleNames,
    bundle: &Bundle,
) -> Result<()> {
    if config.is_vite() {
        return Ok(());
    }
    names
        .register(&bundle.css_modules)
        .map_err(|source| GraphError::Css { source })
}

/// Compiled stylesheet `match` globs and registered routes for one generation.
/// `literal_separator` keeps `*` and `?` inside one path segment. Backslash escaping is
/// off on every platform, because globset turns it on by default only where `\` is not
/// a path separator, so the same pattern would match differently on Windows.
pub(crate) struct Matchers {
    globs: Vec<(usize, GlobMatcher)>,
    routes: OnceLock<StylesheetRoutes>,
}

impl Matchers {
    pub(crate) fn new(config: &ResolvedConfig) -> Result<Self> {
        let mut matchers = Vec::new();
        for (part, rule) in config.stylesheet_rules() {
            match GlobBuilder::new(&rule.r#match)
                .literal_separator(true)
                .backslash_escape(false)
                .build()
            {
                Ok(glob) => matchers.push((part, glob.compile_matcher())),
                Err(source) => {
                    return Err(invalid(
                        &rule.r#match,
                        format!("invalid stylesheet match: {source}"),
                    ));
                }
            }
        }
        Ok(Self {
            globs: matchers,
            routes: OnceLock::new(),
        })
    }

    pub(crate) fn routes(
        &self,
        config: &ResolvedConfig,
        resources: &BTreeMap<String, ResourcePlan>,
    ) -> &StylesheetRoutes {
        self.routes
            .get_or_init(|| StylesheetRoutes::registered(resources, config.renderer().as_deref()))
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

/// The standalone stylesheet roots that the catalogue config or components declare.
pub fn local_roots(
    config: &ResolvedConfig,
    component_stylesheets: &BTreeMap<String, Vec<String>>,
) -> BTreeMap<String, StylesheetRoot> {
    let mut roots = BTreeMap::new();
    for (part, rule) in config.stylesheet_rules() {
        for path in rule
            .stylesheets
            .iter()
            .chain(rule.light_stylesheets.iter().flatten())
            .chain(rule.dark_stylesheets.iter().flatten())
        {
            if external(path) || path.starts_with('$') {
                continue;
            }
            let Some(logical) = config.part_repository_path(part, path) else {
                continue;
            };
            roots.entry(logical.clone()).or_insert(StylesheetRoot {
                path: logical.clone(),
                stylesheets: vec![logical],
                excluded: Default::default(),
                vite_folder: None,
                local_css: true,
            });
        }
    }
    for paths in component_stylesheets.values() {
        for path in paths {
            let Some(logical) = config.declared_repository_path(path) else {
                continue;
            };
            roots.entry(logical.clone()).or_insert(StylesheetRoot {
                path: logical.clone(),
                stylesheets: vec![logical],
                excluded: Default::default(),
                vite_folder: None,
                local_css: true,
            });
        }
    }
    roots
}

pub(crate) struct LinkInput<'a> {
    pub(crate) matchers: &'a Matchers,
    pub(crate) config: &'a ResolvedConfig,
    pub(crate) path: &'a str,
    pub(crate) route: &'a str,
    pub(crate) scheme: ColorScheme,
    pub(crate) components: &'a [String],
    pub(crate) inputs: &'a DeliveryInputs,
    pub(crate) resources: &'a BTreeMap<String, ResourcePlan>,
}

/// Build ordered stylesheet links. Local values without a repository path are skipped;
/// loading and declaration validation reject them for normal inputs.
pub(crate) fn links<'a>(
    input: &LinkInput<'_>,
    module_links: impl IntoIterator<Item = &'a String>,
) -> Vec<String> {
    let LinkInput {
        matchers,
        config,
        path,
        route,
        scheme,
        components,
        inputs,
        resources,
    } = input;
    let registered = matchers.routes(config, resources);
    let mut links = Vec::new();
    let mut shared = Vec::new();
    let mut specific = Vec::new();
    let mut matched_part = 0;
    for (rule, matcher) in config.stylesheet_rules().into_iter().zip(&matchers.globs) {
        let (part, rule) = rule;
        let (matcher_part, matcher) = matcher;
        debug_assert_eq!(part, *matcher_part);
        if !matcher.is_match(format!("{path}/index.html")) {
            continue;
        }
        matched_part = part;
        shared = rule.stylesheets.clone();
        specific = match scheme {
            ColorScheme::Light => rule.light_stylesheets.clone().unwrap_or_default(),
            ColorScheme::Dark => rule.dark_stylesheets.clone().unwrap_or_default(),
        };
        break;
    }
    let configured: Vec<_> = shared
        .iter()
        .chain(&specific)
        .filter(|path| !path.starts_with('$'))
        .filter_map(|path| {
            if external(path) {
                Some(path.clone())
            } else {
                config.part_repository_path(matched_part, path)
            }
        })
        .collect();
    let component_paths = || {
        components
            .iter()
            .flat_map(|component| {
                inputs
                    .component_stylesheets
                    .get(component)
                    .into_iter()
                    .flatten()
            })
            .filter(|path| {
                config
                    .declared_repository_path(path)
                    .is_some_and(|logical| !configured.contains(&logical))
            })
            .cloned()
    };
    let mut ordered = Vec::new();
    let mut marker = false;
    for value in shared {
        if value == "$componentStylesheets" {
            ordered.extend(component_paths());
            marker = true;
        } else {
            ordered.push(value);
        }
    }
    if !marker {
        ordered.extend(component_paths());
    }
    ordered.extend(specific);
    for path in ordered {
        let href = if external(&path) {
            path
        } else if let Some(css) = registered.local.get(&path).or_else(|| {
            config
                .part_repository_path(matched_part, &path)
                .or_else(|| config.declared_repository_path(&path))
                .and_then(|logical| registered.local.get(&logical))
        }) {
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

#[cfg(test)]
#[path = "_tests_/stylesheet_links_tests.rs"]
mod stylesheet_links_tests;
