//! Strict, data-only authored configuration shapes.

use std::collections::BTreeMap;
use std::path::PathBuf;

use mokly_model::axes::ColorScheme;
use serde::{Deserialize, Serialize};
use ts_rs::{Config as TsConfig, TS};

pub use crate::config_source_packages::{SourcePackage, SourcePackages};
use crate::discovery::{SourceFile, SourceKind};
use crate::storybook_roots::ResolvedStorybook;

/// Storybook folder used by roots without an explicit setting.
pub const DEFAULT_STORYBOOK_FOLDER: &str = ".storybook";

/// Data-only JSON configuration, validated before resolution.
#[derive(Clone, Debug, PartialEq, Default, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(rename = "MoklyConfig", optional_fields)]
pub struct Config {
    /// Editor schema reference; never fetched or executed.
    #[serde(rename = "$schema")]
    pub schema: Option<String>,
    /// Root definitions in configured order.
    pub roots: Option<Vec<RootConfig>>,
    /// Product parts in configuration order. When absent, the flat fields form one part.
    pub parts: Option<Vec<PartConfig>>,
    /// Config-relative repository root.
    pub repo_root: Option<String>,
    /// Light-first effective scheme set.
    #[ts(type = "Array<\"light\" | \"dark\">", optional)]
    pub color_schemes: Option<Vec<ColorScheme>>,
    /// Ordered prop names that can name a story component use after its key.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub instance_name_props: Option<Vec<String>>,
    /// Optional consumer React provider module.
    pub renderer: Option<String>,
    /// Optional consumer PostCSS module.
    pub postcss: Option<String>,
    /// Compiler selected for JavaScript compilation.
    #[serde(skip_serializing_if = "compiler_is_mokly")]
    pub compiler: Option<CompilerConfig>,
    /// Consumer bundler resolution settings.
    pub module_resolution: Option<ModuleResolution>,
    /// Ordered route-to-stylesheet rules.
    pub stylesheets: Option<Vec<StylesheetRule>>,
    /// Comparison settings.
    pub review: Option<ReviewConfig>,
    /// Additional watch settings.
    pub watch: Option<WatchConfig>,
}

/// One product's source roots and authored setup.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(optional_fields)]
pub struct PartConfig {
    /// Configuration-relative base folder. The configuration folder is the default.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dir: Option<String>,
    /// Root definitions in this part's base folder.
    pub roots: Option<Vec<RootConfig>>,
    /// React renderer module in this part's base folder.
    pub renderer: Option<String>,
    /// PostCSS module in this part's base folder.
    pub postcss: Option<String>,
    /// Route-to-stylesheet rules in this part's base folder.
    pub stylesheets: Option<Vec<StylesheetRule>>,
}

impl PartConfig {
    /// Build the one part represented by the flat configuration shape.
    pub fn from_flat(config: &Config) -> Self {
        Self {
            dir: None,
            roots: config.roots.clone(),
            renderer: config.renderer.clone(),
            postcss: config.postcss.clone(),
            stylesheets: config.stylesheets.clone(),
        }
    }
}

/// One root's authored selection and identity rules.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(deny_unknown_fields)]
#[ts(optional_fields)]
pub struct RootConfig {
    /// Config-relative existing directory, empty when Storybook supplies it.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub dir: String,
    /// Safe relative POSIX globs, or the default entry globs.
    pub files: Option<Vec<String>>,
    /// Complete path prefix, when present.
    pub path: Option<String>,
    /// Directory names omitted from derived paths.
    pub transparent: Option<Vec<String>>,
    /// Config-relative existing Storybook folder, or the repository default.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub storybook: Option<StorybookConfig>,
}

/// Authored forms of a Storybook folder.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(untagged, deny_unknown_fields)]
pub enum StorybookConfig {
    /// Folder path relative to the configuration file.
    Folder(String),
    /// Object form of the folder setting.
    Options {
        /// Folder path relative to the configuration file.
        config: String,
        /// Published Storybook base URL.
        #[serde(skip_serializing_if = "Option::is_none")]
        #[ts(optional)]
        url: Option<String>,
    },
}

impl StorybookConfig {
    pub(crate) fn folder(&self) -> &str {
        match self {
            Self::Folder(folder) | Self::Options { config: folder, .. } => folder,
        }
    }
}

/// The selected JavaScript compiler or its options.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, TS)]
#[serde(untagged)]
pub enum CompilerConfig {
    /// Select a compiler by name.
    Name(CompilerName),
    /// Select a compiler with its options.
    Options(CompilerOptions),
}

/// Supported JavaScript compilers.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum CompilerName {
    /// Mokly's esbuild compile path.
    Mokly,
    /// The Vite adapter.
    Vite,
}

/// Options for a selected compiler.
#[derive(Clone, Debug, Deserialize, PartialEq, Serialize, TS)]
#[serde(deny_unknown_fields)]
#[ts(optional_fields)]
pub struct CompilerOptions {
    /// Compiler name.
    pub name: CompilerName,
    /// Configuration-relative path to the optional Vite setup file.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub config: Option<String>,
}

fn compiler_is_mokly(value: &Option<CompilerConfig>) -> bool {
    matches!(
        value,
        None | Some(CompilerConfig::Name(CompilerName::Mokly))
    )
}

/// Consumer module resolution options.
#[derive(Clone, Debug, PartialEq, Default, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(optional_fields)]
pub struct ModuleResolution {
    /// Bare package aliases.
    pub aliases: Option<BTreeMap<String, String>>,
    /// Ordered resolution conditions.
    pub conditions: Option<Vec<String>>,
    /// Extension loaders; CSS extensions accept only empty.
    pub loaders: Option<BTreeMap<String, ModuleLoader>>,
    /// Ordered package entry fields.
    pub main_fields: Option<Vec<String>>,
    /// Config-relative consumer package roots.
    pub package_roots: Option<Vec<String>>,
    /// Ordered extension lookup list.
    pub resolve_extensions: Option<Vec<String>>,
    /// Workspace source overrides keyed by package name.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source_packages: Option<SourcePackages>,
}

/// Supported sidecar loaders. CSS is owned by the core.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum ModuleLoader {
    /// Base64 string.
    Base64,
    /// Binary data.
    Binary,
    /// Data URL.
    Dataurl,
    /// Empty module.
    Empty,
    /// File artifact, validated by the import stage.
    File,
    /// JavaScript.
    Js,
    /// JSON.
    Json,
    /// JSX.
    Jsx,
    /// Plain string.
    Text,
    /// TypeScript.
    Ts,
    /// TypeScript JSX.
    Tsx,
}

/// Route-to-stylesheet rule, in authored order.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(optional_fields)]
pub struct StylesheetRule {
    /// Catalogue route matcher.
    pub r#match: String,
    /// Shared CSS paths, URLs, and the component stylesheet token.
    pub stylesheets: Vec<String>,
    /// Light-only CSS paths and URLs.
    pub light_stylesheets: Option<Vec<String>>,
    /// Dark-only CSS paths and URLs.
    pub dark_stylesheets: Option<Vec<String>>,
}

/// Comparison configuration.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(deny_unknown_fields)]
#[ts(optional_fields)]
pub struct ReviewConfig {
    /// Git base ref, default origin/main.
    pub base: Option<String>,
    /// Run lifecycle scripts during base dependency installation when enabled.
    #[serde(rename = "baseInstallScripts")]
    pub base_install_scripts: Option<bool>,
}

/// Additional watched authored inputs.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(optional_fields)]
pub struct WatchConfig {
    /// Nonnegative debounce interval, default 75.
    pub debounce_ms: Option<f64>,
    /// Ordered additional watch rules.
    pub rules: Option<Vec<WatchRule>>,
}

/// One additional watch classification.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(deny_unknown_fields)]
pub struct WatchRule {
    /// Desired classification, below package-owned classifications.
    pub action: WatchAction,
    /// Repository-relative safe globs.
    pub paths: Vec<String>,
}

/// Authored additional watch action.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum WatchAction {
    /// Ignore unrelated matching files.
    Ignore,
    /// Rebuild on a matching authored input.
    Rebuild,
    /// Reload on a matching public asset.
    Reload,
}

/// Configuration paths resolved through one source-tree identity pass.
#[derive(Clone, Debug, PartialEq)]
pub struct ResolvedConfig {
    /// Authored settings, with schemes and ordered lists normalized.
    pub input: Config,
    /// Configuration file in the source tree.
    pub file: PathBuf,
    /// Canonical repository identity.
    pub repo_root: PathBuf,
    /// Configured modules under their resolved repository-relative source identities.
    pub modules: ResolvedModules,
    /// Confined config, module, and local stylesheet sources, with physical aliases.
    pub authored_inputs: Vec<PathBuf>,
    /// Root definitions with their lexical and physical directories.
    pub roots: Vec<ResolvedRoot>,
}

impl ResolvedConfig {
    /// The compiler selected by this configuration.
    pub fn compiler(&self) -> CompilerName {
        match self.input.compiler.as_ref() {
            None | Some(CompilerConfig::Name(CompilerName::Mokly)) => CompilerName::Mokly,
            Some(CompilerConfig::Name(CompilerName::Vite))
            | Some(CompilerConfig::Options(CompilerOptions {
                name: CompilerName::Vite,
                ..
            })) => CompilerName::Vite,
            Some(CompilerConfig::Options(CompilerOptions {
                name: CompilerName::Mokly,
                ..
            })) => CompilerName::Mokly,
        }
    }

    /// Whether this side compiles JavaScript through the Vite adapter.
    pub fn is_vite(&self) -> bool {
        self.compiler() == CompilerName::Vite
    }

    /// Return the effective parts in configuration order.
    pub fn parts(&self) -> Vec<PartConfig> {
        self.input
            .parts
            .clone()
            .unwrap_or_else(|| vec![PartConfig::from_flat(&self.input)])
    }

    /// Return the part that owns a resolved root.
    pub fn part_index_for_root(&self, root_index: usize) -> usize {
        let parts = self.parts();
        let mut offset = 0;
        for (index, part) in parts.iter().enumerate() {
            let count = part.roots.as_ref().map_or(1, Vec::len);
            if root_index < offset + count {
                return index;
            }
            offset += count;
        }
        parts.len().saturating_sub(1)
    }

    /// Return the lexical base folder of a part.
    pub fn part_directory(&self, part_index: usize) -> PathBuf {
        let folder = self
            .parts()
            .into_iter()
            .nth(part_index)
            .and_then(|part| part.dir)
            .unwrap_or_else(|| ".".into());
        crate::config::normalize(&self.file.parent().unwrap_or(&self.repo_root).join(folder))
    }

    /// Resolve a path authored by a part to a repository-relative path.
    pub fn part_repository_path(&self, part_index: usize, value: &str) -> Option<String> {
        let path = crate::config::normalize(&self.part_directory(part_index).join(value));
        crate::config_paths::confined_to_repository(&self.repo_root, &[&path])
            .then(|| crate::config::relative(&path, &self.repo_root))
    }

    /// Iterate all part stylesheet rules in configuration order.
    pub fn stylesheet_rules(&self) -> Vec<(usize, StylesheetRule)> {
        self.parts()
            .into_iter()
            .enumerate()
            .flat_map(|(index, part)| {
                part.stylesheets
                    .unwrap_or_default()
                    .into_iter()
                    .map(move |rule| (index, rule))
            })
            .collect()
    }

    /// Give each compiled stories file the Storybook folder of its discovered root.
    pub fn storybook_folders(&self, files: &[SourceFile]) -> BTreeMap<String, String> {
        files
            .iter()
            .filter(|file| file.kind == SourceKind::Stories)
            .map(|file| {
                (
                    file.path.clone(),
                    self.roots[file.root_index].storybook.as_str().to_owned(),
                )
            })
            .collect()
    }

    /// Normalized source overrides authored by this side.
    pub fn source_packages(&self) -> Option<&SourcePackages> {
        self.input
            .module_resolution
            .as_ref()?
            .source_packages
            .as_ref()
    }
}

/// Configured module identities and retained source resolution settings.
#[derive(Clone, Debug, PartialEq, Default, Serialize)]
pub struct ResolvedModules {
    /// Renderer module's repository-relative POSIX identity.
    pub renderer: Option<String>,
    /// PostCSS module's repository-relative POSIX identity.
    pub postcss: Option<String>,
    /// Optional compiler setup file's repository-relative POSIX identity.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub compiler_config: Option<String>,
    /// Working override map attached when the base configuration loads.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub working_source_packages: Option<SourcePackages>,
}

/// One root with its projected physical identity.
#[derive(Clone, Debug, PartialEq)]
pub struct ResolvedRoot {
    /// Authored root fields.
    pub input: RootConfig,
    /// Lexical source-tree root.
    pub directory: PathBuf,
    /// Canonical root identity.
    pub identity: PathBuf,
    /// Storybook folder and the origin of roots selected by its main file.
    pub storybook: ResolvedStorybook,
}

/// Generate the public TypeScript configuration declarations.
pub fn typescript() -> String {
    let config = TsConfig::default().with_large_int("number");
    let mut text = String::from("// Generated by cargo xtask generate-types. Do not edit.\n\n");
    for declaration in [
        Config::decl(&config),
        PartConfig::decl(&config),
        RootConfig::decl(&config),
        StorybookConfig::decl(&config),
        CompilerConfig::decl(&config),
        CompilerName::decl(&config),
        CompilerOptions::decl(&config),
        ModuleResolution::decl(&config),
        ModuleLoader::decl(&config),
        StylesheetRule::decl(&config),
        ReviewConfig::decl(&config),
        WatchConfig::decl(&config),
        WatchRule::decl(&config),
        WatchAction::decl(&config),
        SourcePackage::decl(&config),
    ] {
        text.push_str("// prettier-ignore\nexport ");
        text.push_str(
            &declaration
                .lines()
                .map(str::trim_end)
                .collect::<Vec<_>>()
                .join("\n"),
        );
        text.push_str("\n\n");
    }
    format!("{}\n", text.trim_end())
}

#[cfg(test)]
#[path = "_tests_/config_vite_tests.rs"]
mod config_vite_tests;
