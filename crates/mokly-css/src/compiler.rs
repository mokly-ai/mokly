//! Prepare stylesheet closures before the pure lightningcss bundler runs.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Arc;

use lightningcss::stylesheet::{ParserOptions, StyleSheet};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_source_interface::tree::SourceTree;

use crate::delivery_record::physical_path;
use crate::error::{AssetFailure, CssError, Result, TransformFailure};
use crate::resolution::Resolution;
use crate::resolver::ImportResolver;
use crate::types::{Bundle, CssProcessor, StylesheetBundler, StylesheetRoot, ViteStylesheetFolder};
use crate::{delivery, modules, paths, syntax};

/// Source-tree compiler with injected resolution and consumer processing.
pub struct Compiler {
    /// Working tree or Git blob source.
    pub tree: Arc<dyn SourceTree>,
    /// Tree-local repository identity.
    pub repo_root: PathBuf,
    /// Consumer-compatible stylesheet resolver.
    pub resolver: Arc<dyn ImportResolver>,
    /// Resolution settings used to identify package-name imports.
    pub resolution: Resolution,
    /// Identity or sidecar PostCSS step.
    pub processor: Arc<dyn CssProcessor>,
}

/// Whether Mokly's own compiler scopes the classes of a stylesheet.
pub fn compiled_module(path: &str) -> bool {
    path.ends_with(".module.css")
}

pub(crate) struct Preparation<'a> {
    pub(crate) compiler: &'a Compiler,
    root: &'a StylesheetRoot,
    pub(crate) sources: BTreeMap<String, String>,
    pub(crate) resolutions: BTreeMap<(String, String), String>,
    pub(crate) result: Bundle,
}

impl StylesheetBundler for Compiler {
    fn bundle(&self, root: &StylesheetRoot) -> Result<Bundle> {
        let mut preparation = self.prepare(root, if root.local_css { "" } else { ".css" })?;
        for stylesheet in &root.stylesheets {
            if !preparation.drops(stylesheet, compiled_module(stylesheet)) {
                preparation.source(stylesheet, stylesheet)?;
            }
        }
        preparation.finish()
    }
}

impl Compiler {
    /// Whether a resolved import used package lookup. A bare path first tries the folder of
    /// its importer, as the same relative path does.
    fn is_package_import(&self, importer: &str, specifier: &str) -> bool {
        !specifier.starts_with(['.', '/'])
            && (self.resolution.aliased(specifier)
                || self
                    .resolver
                    .resolve(importer, &format!("./{specifier}"))
                    .is_err())
    }

    pub(crate) fn prepare<'a>(
        &'a self,
        root: &'a StylesheetRoot,
        suffix: &str,
    ) -> Result<Preparation<'a>> {
        let mut route = match root
            .vite_folder
            .as_ref()
            .and_then(ViteStylesheetFolder::route_prefix)
        {
            Some(folder) => paths::prefixed_renderer_route(folder, &root.path),
            None => paths::route("styles", &root.path),
        };
        if !paths::portable(&route, false) {
            return Err(CssError::RootRoute {
                path: root.path.clone(),
            });
        }
        route.push_str(suffix);
        Ok(Preparation {
            compiler: self,
            root,
            sources: BTreeMap::new(),
            resolutions: BTreeMap::new(),
            result: Bundle {
                resolution_files: Default::default(),
                resolution_directories: Default::default(),
                resolution_roots: Default::default(),
                read_evidence: Default::default(),
                route,
                css: String::new(),
                assets: BTreeMap::new(),
                css_modules: BTreeMap::new(),
                css_module_named_exports: BTreeMap::new(),
                delivered: Default::default(),
                inputs: BTreeMap::new(),
                imported_by: BTreeMap::new(),
                repository_aliases: Default::default(),
                dependency_digests: BTreeMap::new(),
                plugin_inputs: BTreeMap::new(),
                directories: Vec::new(),
            },
        })
    }
}

impl Preparation<'_> {
    pub(crate) fn finish(mut self) -> Result<Bundle> {
        let root = self.root;
        let synthetic = format!("{}.mokly-root.css", root.path);
        let mut imports = String::new();
        for stylesheet in &root.stylesheets {
            if !self.sources.contains_key(stylesheet) {
                continue;
            }
            imports.push_str(&format!("@import \"{}\";\n", stylesheet));
            self.resolutions
                .insert((root.path.clone(), stylesheet.clone()), stylesheet.clone());
            self.resolutions
                .insert((synthetic.clone(), stylesheet.clone()), stylesheet.clone());
        }
        self.sources.insert(synthetic.clone(), imports);
        self.result.css = delivery::bundle(&synthetic, &self)?;
        tracing::debug!(
            root = root.path,
            inputs = self.result.inputs.len(),
            "stylesheet bundled"
        );
        Ok(self.result)
    }
}

impl Preparation<'_> {
    fn source(&mut self, path: &str, importer: &str) -> Result<()> {
        if self.sources.contains_key(path) {
            return Ok(());
        }
        let bytes = self.source_bytes(path, importer)?;
        let source = match String::from_utf8(bytes) {
            Ok(source) => source,
            Err(_) => {
                return Err(CssError::Import {
                    stylesheet: importer.into(),
                    specifier: path.into(),
                });
            }
        };
        self.sources.insert(path.into(), String::new());
        let mut edits = Vec::new();
        for reference in syntax::references(&source)
            .into_iter()
            .filter(|reference| reference.import && !paths::external(&reference.value))
        {
            if reference.late {
                return Err(CssError::Transform {
                    kind: TransformFailure::LateImport,
                    message: MessageText::from(fixed!(
                        "CSS @import must come before style rules in "
                    ))
                    .input(path)
                    .fixed(fixed!(": "))
                    .input(&reference.value)
                    .fixed(fixed!("; move the import before other rules")),
                });
            }
            let target = self.compiler.resolver.resolve(path, &reference.value)?;
            if self.drops(&target, compiled_module(&target))
                && let Some((start, end)) = reference.rule
            {
                edits.push((start, end, String::new()));
            }
        }
        let pruned = syntax::replace(path, &source, edits)?;
        let processed = self
            .compiler
            .processor
            .process(path, &pruned, &self.root.excluded)?;
        for (file, mut origin) in processed.plugin_inputs {
            if let Some(prior) = self.result.plugin_inputs.get(&file) {
                origin.import = origin.import.max(prior.import);
            }
            self.result.plugin_inputs.insert(file, origin);
        }
        self.result.read_evidence.extend(processed.read_evidence);
        self.result.directories.extend(processed.directories);
        self.result.dependency_digests.extend(processed.inputs);
        let mut edits = Vec::new();
        for reference in syntax::references(&processed.text) {
            if reference.image_set_string && !paths::external(&reference.value) {
                return Err(CssError::Asset {
                    kind: AssetFailure::ImageSet,
                    message: MessageText::from(fixed!("image-set() string URL is unsupported in "))
                        .input(path)
                        .fixed(fixed!(": "))
                        .input(&reference.value)
                        .fixed(fixed!(
                            "; wrap the URL in url() so Mokly can validate and deliver the asset"
                        )),
                });
            }
            if paths::external(&reference.value) {
                continue;
            }
            if reference.import {
                let target = self.compiler.resolver.resolve(path, &reference.value)?;
                if self.drops(&target, compiled_module(&target)) {
                    if let Some((start, end)) = reference.rule {
                        edits.push((start, end, String::new()));
                    }
                } else {
                    self.resolutions
                        .insert((path.into(), reference.value.clone()), target.clone());
                    self.source(&target, path)?;
                    if self.compiler.is_package_import(path, &reference.value) {
                        self.record_package_import(&target);
                    }
                }
            } else {
                let rewritten = self.asset(path, &reference.value)?;
                edits.push((
                    reference.start,
                    reference.end,
                    format!("url(\"{rewritten}\")"),
                ));
            }
        }
        let transformed = syntax::replace(path, &processed.text, edits)?;
        let transformed = if compiled_module(path) {
            let (text, exports) = modules::scope(path, &transformed)?;
            self.result.css_modules.insert(path.into(), exports);
            text
        } else {
            if let Err(error) = StyleSheet::parse(
                &transformed,
                ParserOptions {
                    filename: path.into(),
                    ..Default::default()
                },
            ) {
                return Err(CssError::Transform {
                    kind: TransformFailure::Syntax,
                    message: MessageText::from(fixed!("could not transform CSS "))
                        .input(path)
                        .fixed(fixed!(": "))
                        .input(&error.kind)
                        .fixed(fixed!("; fix the stylesheet and rebuild")),
                });
            }
            transformed
        };
        self.deliver(path, transformed);
        Ok(())
    }

    /// Whether an earlier root delivered the stylesheet that `path` reaches.
    pub(crate) fn drops(&self, path: &str, module: bool) -> bool {
        self.root.excluded.holds(path, module, |path| {
            physical_path(self.compiler.tree.as_ref(), &self.compiler.repo_root, path)
        })
    }

    /// Keep a transformed stylesheet for the bundle.
    pub(crate) fn deliver(&mut self, path: &str, css: String) {
        self.sources.insert(path.into(), css);
        self.result.delivered.insert(path.into());
    }

    pub(crate) fn source_bytes(&mut self, path: &str, importer: &str) -> Result<Vec<u8>> {
        let bytes = self.read(path).ok_or_else(|| CssError::Import {
            stylesheet: importer.into(),
            specifier: path.into(),
        })?;
        self.result.inputs.insert(path.into(), bytes.clone());
        self.alias(path, &bytes, importer);
        self.result
            .imported_by
            .entry(path.into())
            .or_insert_with(|| importer.into());
        Ok(bytes)
    }
}
