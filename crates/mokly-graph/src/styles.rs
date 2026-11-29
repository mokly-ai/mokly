//! Configured stylesheet roots and ordered view-specific links.

use std::collections::BTreeMap;
use std::iter;
use std::sync::OnceLock;

use globset::{GlobBuilder, GlobMatcher};
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_css::names::ModuleNames;
use mokly_css::types::{Bundle, StylesheetRoot};
use mokly_html::tree;
use mokly_html::tree::Node;
use mokly_model::axes::ColorScheme;
use mokly_model::routes;

use crate::delivery_inputs::DeliveryInputs;
use crate::error::{GraphError, Result, invalid};
use crate::types::ResourcePlan;

pub(crate) fn register_modules(
    config: &ResolvedConfig,
    names: &mut ModuleNames,
    bundle: &Bundle,
) -> Result<()> {
    if config.vite() {
        return Ok(());
    }
    names
        .register(&bundle.css_modules)
        .map_err(|source| GraphError::Css { source })
}

#[derive(Default)]
struct StylesheetRoutes {
    local: BTreeMap<String, String>,
    modules: BTreeMap<String, String>,
}

impl StylesheetRoutes {
    fn registered(resources: &BTreeMap<String, ResourcePlan>) -> Self {
        let mut routes = Self::default();
        for (route, resource) in resources {
            if resource.asset.is_some() {
                continue;
            }
            let by_source = if resource.root.local_css {
                &mut routes.local
            } else {
                &mut routes.modules
            };
            by_source.insert(resource.root.path.clone(), route.clone());
        }
        routes
    }
}

/// Compiled stylesheet `match` globs and registered routes for one generation.
/// `literal_separator` keeps `*` and `?` inside one path segment. Backslash escaping is
/// off on every platform, because globset turns it on by default only where `\` is not
/// a path separator, so the same pattern would match differently on Windows.
pub(crate) struct Matchers {
    globs: Vec<GlobMatcher>,
    routes: OnceLock<StylesheetRoutes>,
}

impl Matchers {
    pub(crate) fn new(config: &ResolvedConfig) -> Result<Self> {
        let mut matchers = Vec::new();
        for rule in config.input.stylesheets.iter().flatten() {
            match GlobBuilder::new(&rule.r#match)
                .literal_separator(true)
                .backslash_escape(false)
                .build()
            {
                Ok(glob) => matchers.push(glob.compile_matcher()),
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
}

/// Collect one root per local configured stylesheet, declared component stylesheet,
/// and module CSS root. A declared file becomes a stylesheet node like a configured
/// one: an edit changes the node's input key, and changed delivered CSS changes the
/// keys of the views that link it. Local values without a repository path are skipped;
/// loading and declaration validation reject them for normal inputs.
pub(crate) fn roots(
    config: &ResolvedConfig,
    inputs: &DeliveryInputs,
) -> BTreeMap<String, StylesheetRoot> {
    let mut roots = local_roots(config, &inputs.component_stylesheets);
    for root in &inputs.stylesheet_roots {
        roots
            .entry(root.path.clone())
            .or_insert_with(|| root.clone());
    }
    roots
}

/// The standalone stylesheet roots that the catalogue config or components declare.
pub fn local_roots(
    config: &ResolvedConfig,
    component_stylesheets: &BTreeMap<String, Vec<String>>,
) -> BTreeMap<String, StylesheetRoot> {
    let mut roots = BTreeMap::new();
    for rule in config.input.stylesheets.iter().flatten() {
        for path in rule
            .stylesheets
            .iter()
            .chain(rule.light_stylesheets.iter().flatten())
            .chain(rule.dark_stylesheets.iter().flatten())
        {
            if external(path) || path.starts_with('$') {
                continue;
            }
            let Some(logical) = config.repository_path(path) else {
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
            let Some(logical) = config.repository_path(path) else {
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
    pub(crate) module: &'a str,
}

/// Build ordered stylesheet links. Local values without a repository path are skipped;
/// loading and declaration validation reject them for normal inputs.
pub(crate) fn links(input: &LinkInput<'_>) -> Result<Vec<String>> {
    let LinkInput {
        matchers,
        config,
        path,
        route,
        scheme,
        components,
        inputs,
        resources,
        module,
    } = input;
    let registered = matchers
        .routes
        .get_or_init(|| StylesheetRoutes::registered(resources));
    let mut links = Vec::new();
    let mut shared = Vec::new();
    let mut specific = Vec::new();
    for (rule, matcher) in config
        .input
        .stylesheets
        .iter()
        .flatten()
        .zip(&matchers.globs)
    {
        if !matcher.is_match(format!("{path}/index.html")) {
            continue;
        }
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
                config.repository_path(path)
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
                    .repository_path(path)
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
        } else if let Some(css) = config
            .repository_path(&path)
            .and_then(|logical| registered.local.get(&logical))
        {
            routes::relative(route, css)
        } else {
            continue;
        };
        if !links.contains(&href) {
            links.push(href);
        }
    }
    let renderer = config.renderer();
    for root in renderer
        .as_deref()
        .into_iter()
        .chain(inputs.story_previews.get(*module).map(String::as_str))
        .chain(iter::once(*module))
    {
        if let Some(css) = registered.modules.get(root) {
            let href = routes::relative(route, css);
            if !links.contains(&href) {
                links.push(href);
            }
        }
    }
    Ok(links)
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
