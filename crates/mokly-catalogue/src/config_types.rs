//! Strict, data-only authored configuration shapes.

use std::collections::BTreeMap;
use std::path::PathBuf;

use mokly_model::axes::ColorScheme;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::config_compiler::{CompilerConfig, selects_mokly};
use crate::config_parts::PartConfig;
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
    /// Root definitions of the flat shape, in configured order.
    pub roots: Option<Vec<RootConfig>>,
    /// Parts of the parts shape, in configuration order. Without it, the flat
    /// shape forms one part.
    pub parts: Option<Vec<PartConfig>>,
    /// Config-relative repository root.
    pub repo_root: Option<String>,
    /// Light-first effective scheme set.
    #[ts(type = "Array<\"light\" | \"dark\">", optional)]
    pub color_schemes: Option<Vec<ColorScheme>>,
    /// Ordered prop names that can name a story component use after its key.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub instance_name_props: Option<Vec<String>>,
    /// Optional React provider module of the flat shape.
    pub renderer: Option<String>,
    /// Optional PostCSS module of the flat shape.
    pub postcss: Option<String>,
    /// Compiler of the catalogue; Mokly's own compiler by default.
    #[serde(skip_serializing_if = "selects_mokly")]
    pub compiler: Option<CompilerConfig>,
    /// Consumer bundler resolution settings.
    pub module_resolution: Option<ModuleResolution>,
    /// Ordered route-to-stylesheet rules of the flat shape.
    pub stylesheets: Option<Vec<StylesheetRule>>,
    /// Comparison settings.
    pub review: Option<ReviewConfig>,
    /// Additional watch settings.
    pub watch: Option<WatchConfig>,
}

/// One root's authored selection and identity rules.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(deny_unknown_fields)]
#[ts(optional_fields)]
pub struct RootConfig {
    /// Existing directory relative to the base folder of the part, empty when
    /// Storybook supplies the directories.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    #[ts(as = "Option<String>", optional)]
    pub dir: String,
    /// Safe relative POSIX globs, or the default entry globs.
    pub files: Option<Vec<String>>,
    /// Complete path prefix, when present.
    pub path: Option<String>,
    /// Directory names omitted from derived paths.
    pub transparent: Option<Vec<String>>,
    /// Existing Storybook folder relative to the base folder of the part, or the
    /// repository default.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub storybook: Option<StorybookConfig>,
}

/// Authored forms of a Storybook folder.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(untagged, deny_unknown_fields)]
pub enum StorybookConfig {
    /// Folder path relative to the base folder of the part.
    Folder(String),
    /// Object form of the folder setting.
    Options {
        /// Folder path relative to the base folder of the part.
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
