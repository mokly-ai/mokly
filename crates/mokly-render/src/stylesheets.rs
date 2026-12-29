//! Stylesheet services and ordered discovery of stylesheet imports.

use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::sync::Arc;

use mokly_catalogue::config_compiler::CompilerName;
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_css::compiler::compiled_module;
use mokly_css::types::StylesheetRoot;
use mokly_css::vite;
use mokly_source_interface::tree::SourceTree;

use crate::bundle_style_roots::ModuleRoot;
use crate::leases::ContextLease;
use crate::postcss::PostCss;
use crate::postcss_turns::Turns;
use crate::runtime::Runtime;
use crate::side::{SideInputs, dependency_roots};
use crate::sources;
use crate::stylesheet_cache::CachedStylesheets;
use crate::stylesheet_compiler::{CapturingCompiler, RootCompiler, StylesheetPreparation};
use crate::stylesheet_resolution::resolution;
use crate::vite_root_compiler::ViteRootCompiler;
use crate::vite_stylesheets::ViteStylesheets;

/// Stylesheet services and context ownership for one attempt.
pub(crate) struct StylesheetAttempt {
    /// Compilation and its retained preparation probe.
    pub(crate) compiler: Arc<dyn StylesheetPreparation>,
    /// Optional PostCSS context shared with the compiler.
    pub(crate) context: Option<Arc<ContextLease>>,
}

impl StylesheetAttempt {
    /// Retire a used context after successful Serve head preparation when every root remains.
    pub(crate) fn retire_used(&self) {
        if let Some(context) = &self.context
            && context.used_live()
            && self.compiler.kept_every_record()
        {
            context.retire();
        }
    }
}

/// The stylesheet compiler of one side and the key of its records. The PostCSS modules
/// of all parts share the one PostCSS context of the attempt.
pub(crate) fn attempt(
    runtime: &Runtime,
    config: &ResolvedConfig,
    side: &SideInputs,
) -> StylesheetAttempt {
    let vite = match config.compiler() {
        CompilerName::Mokly => false,
        CompilerName::Vite => true,
    };
    let tree = sources::reader(runtime, config, side);
    let resolution = resolution(side);
    let modules: BTreeMap<_, _> = config
        .modules
        .postcss_modules
        .iter()
        .flatten()
        .map(|module| (module.clone(), config.postcss_setting(module)))
        .collect();
    let mut settings = format!(
        "{:?}:{:?}:{:?}:{:?}:{resolution:?}:{:?}:{:?}",
        config.render_key_settings(),
        (&config.modules.renderers, &config.modules.postcss_modules),
        (!modules.is_empty()).then_some(&side.source_root),
        side.module_resolution,
        dependency_roots(side),
        side.repository_roots
    );
    if vite {
        settings.push_str(":vite:");
        settings.push_str(&side.source_root.to_string_lossy());
        settings.push_str(&format!(":{:?}", side.vite_inputs));
    }
    let postcss = (!vite && !modules.is_empty()).then(|| {
        let released = {
            let mut cache = runtime
                .css
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            cache.purge();
            cache.releases.clone()
        };
        let lease = Arc::new(ContextLease::new(
            side.context.clone(),
            settings.clone(),
            runtime.pool.clone(),
            released,
        ));
        runtime.track_head_context(&lease);
        Arc::new(PostCss {
            usage: runtime.dependency_usage.clone(),
            lease,
            pool: runtime.pool.clone(),
            tree: tree.clone(),
            inventory_tree: runtime.inventory_tree.clone(),
            root: config.repo_root.clone(),
            side: side.clone(),
            modules,
            cache: runtime.css.clone(),
            turns: Turns::default(),
            module_digests: Default::default(),
        })
    });
    let context = postcss.as_ref().map(|postcss| postcss.lease.clone());
    let current_tree = runtime.watch_stylesheets.then(|| {
        let mut current = (*tree).clone();
        current.sources = runtime.inventory_tree.clone();
        current.dependencies = runtime.inventory_tree.clone();
        Arc::new(current) as Arc<dyn SourceTree>
    });
    let base = CapturingCompiler {
        tree: tree.clone(),
        root: config.repo_root.clone(),
        resolution,
        postcss,
        watch_sources: runtime
            .watch_stylesheets
            .then(|| runtime.inventory_tree.clone()),
        read_states: runtime.read_states.clone(),
        side: side.clone(),
        deferred_sources: Some(tree.clone()),
    };
    let compiler: Arc<dyn RootCompiler> = if vite {
        Arc::new(ViteRootCompiler {
            base,
            transform: Arc::new(ViteStylesheets::new(runtime, config, side)),
        })
    } else {
        Arc::new(base)
    };
    let compiler = CachedStylesheets::new(
        compiler,
        tree,
        config.repo_root.clone(),
        settings,
        runtime.styles.clone(),
    )
    .with_current_tree(current_tree)
    .with_layout_writes(runtime)
    .with_head(runtime.head_styles.clone().unwrap_or_default());
    let compiler = Arc::new(if vite {
        compiler.with_vite_env(runtime)
    } else {
        compiler
    });
    StylesheetAttempt { compiler, context }
}

#[tracing::instrument(name = "graph.prepare.stylesheet-roots", skip_all)]
pub(crate) fn scan_roots<'a>(
    modules: &BTreeMap<String, Vec<String>>,
    roots: impl IntoIterator<Item = ModuleRoot<'a>>,
    loaders: &BTreeMap<String, String>,
    adapter: bool,
) -> Vec<StylesheetRoot> {
    let stylesheet: fn(&str) -> bool = if adapter {
        vite::stylesheet
    } else {
        |path| path.ends_with(".css")
    };
    let ancestors = stylesheet_ancestors_for(modules, stylesheet);
    let mut seen_roots = BTreeSet::new();
    roots
        .into_iter()
        .filter(|root| seen_roots.insert(root.path))
        .filter_map(|ModuleRoot { path, name }| {
            let mut files = Vec::new();
            visit_for(
                name,
                modules,
                &ancestors,
                &mut BTreeSet::new(),
                &mut files,
                stylesheet,
            );
            files.retain(|file| !ignored_for(file, loaders, adapter));
            (!files.is_empty()).then(|| StylesheetRoot {
                path: path.into(),
                stylesheets: files,
                excluded: Default::default(),
                vite_folder: None,
                local_css: false,
                postcss: None,
            })
        })
        .collect()
}

#[cfg(test)]
fn stylesheet_ancestors(modules: &BTreeMap<String, Vec<String>>) -> BTreeSet<&str> {
    stylesheet_ancestors_for(modules, |path| path.ends_with(".css"))
}

fn stylesheet_ancestors_for(
    modules: &BTreeMap<String, Vec<String>>,
    is_stylesheet: fn(&str) -> bool,
) -> BTreeSet<&str> {
    let mut parents: BTreeMap<&str, Vec<&str>> = BTreeMap::new();
    let mut pending = VecDeque::new();
    for (path, imports) in modules {
        if is_stylesheet(path) {
            pending.push_back(path.as_str());
        }
        for imported in imports {
            parents.entry(imported).or_default().push(path);
            if is_stylesheet(imported) {
                pending.push_back(imported.as_str());
            }
        }
    }
    let mut ancestors = BTreeSet::new();
    while let Some(path) = pending.pop_front() {
        if ancestors.insert(path) {
            pending.extend(parents.get(path).into_iter().flatten().copied());
        }
    }
    ancestors
}

#[cfg(test)]
fn visit(
    path: &str,
    modules: &BTreeMap<String, Vec<String>>,
    ancestors: &BTreeSet<&str>,
    seen: &mut BTreeSet<String>,
    files: &mut Vec<String>,
) {
    visit_for(path, modules, ancestors, seen, files, |path| {
        path.ends_with(".css")
    });
}

fn visit_for(
    path: &str,
    modules: &BTreeMap<String, Vec<String>>,
    ancestors: &BTreeSet<&str>,
    seen: &mut BTreeSet<String>,
    files: &mut Vec<String>,
    is_stylesheet: fn(&str) -> bool,
) {
    let mut pending = vec![path];
    while let Some(path) = pending.pop() {
        if !is_stylesheet(path) && !ancestors.contains(path) {
            continue;
        }
        if !seen.insert(path.into()) {
            continue;
        }
        if is_stylesheet(path) {
            files.push(path.into());
        } else {
            pending.extend(
                modules
                    .get(path)
                    .into_iter()
                    .flatten()
                    .rev()
                    .map(String::as_str),
            );
        }
    }
}

pub(crate) fn css_module(path: &str, adapter: bool) -> bool {
    if adapter {
        vite::css_module(path)
    } else {
        compiled_module(path)
    }
}

pub(crate) fn ignored_for(path: &str, loaders: &BTreeMap<String, String>, adapter: bool) -> bool {
    loaders.get(".css").is_some_and(|loader| loader == "empty")
        || css_module(path, adapter)
            && loaders
                .get(".module.css")
                .is_some_and(|loader| loader == "empty")
}

#[cfg(test)]
#[path = "_tests_/stylesheet_walk_tests.rs"]
mod stylesheet_walk_tests;
