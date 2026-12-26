//! Resolve TypeScript build and source folders in the selected package.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::slice;

use jsonc_parser::{ParseOptions, parse_to_serde_value};
use mokly_source_interface::tree::SourceTree;
use serde_json::Value;

use crate::resolution::Resolution;
use crate::workspace_extends;
use crate::workspace_files::{SideFiles, joined};
use crate::workspace_sources::{regular_file, repository_path};

type Settings = BTreeMap<&'static str, Option<PathBuf>>;

/// The references that a chain follows.
#[derive(Clone, Copy, Eq, PartialEq)]
pub(crate) enum Follow {
    /// Every reference that Mokly can read.
    Shared,
    /// Only relative files in the repository outside `node_modules`.
    Local,
}

/// The layout folders of one package chain.
pub(crate) struct Layout {
    /// The build folder and its source folder, or nothing when the convention applies.
    pub(crate) folders: Option<(PathBuf, PathBuf)>,
    /// Whether the chain has a reference that `Follow::Local` leaves out.
    pub(crate) shared: bool,
}

/// Read both layout settings of a package, including the configurations that it extends.
pub(crate) fn read(
    tree: &dyn SourceTree,
    repo: &Path,
    package: &Path,
    settings: &Resolution,
    follow: Follow,
) -> Layout {
    let mut reader = Configurations {
        files: SideFiles {
            tree,
            repo,
            settings,
        },
        package,
        follow,
        shared: false,
        seen: BTreeMap::new(),
        reading: Vec::new(),
    };
    let folders = reader.folders();
    Layout {
        folders,
        shared: reader.shared,
    }
}

/// Whether a configuration, or one that it extends, can map an import to a file. A text that
/// Mokly cannot read counts, because esbuild can read more forms.
pub(crate) fn maps_imports(bytes: &[u8]) -> bool {
    let text = String::from_utf8_lossy(bytes);
    let text = text.trim_start_matches('\u{feff}');
    parse_to_serde_value::<Value>(text, &TSCONFIG_SYNTAX).map_or(true, |config| {
        let options = config.get("compilerOptions");
        config.get("extends").is_some()
            || ["paths", "baseUrl"]
                .iter()
                .any(|key| options.is_some_and(|options| options.get(key).is_some()))
    })
}

struct Configurations<'a> {
    files: SideFiles<'a>,
    package: &'a Path,
    follow: Follow,
    shared: bool,
    seen: BTreeMap<PathBuf, Settings>,
    reading: Vec<PathBuf>,
}

impl Configurations<'_> {
    fn folders(&mut self) -> Option<(PathBuf, PathBuf)> {
        let mut settings = self.read(&self.package.join("tsconfig.json"))?;
        let build = settings.remove("outDir")??;
        let source = settings.remove("rootDir")??;
        (build.starts_with(self.package) && source.starts_with(self.package))
            .then_some((build, source))
    }

    fn read(&mut self, file: &Path) -> Option<Settings> {
        if self.reading.len() >= 32 || self.reading.iter().any(|current| current == file) {
            return None;
        }
        if let Some(settings) = self.seen.get(file) {
            return Some(settings.clone());
        }
        self.reading.push(file.into());
        let settings = self.options(file);
        self.reading.pop();
        let settings = settings?;
        self.seen.insert(file.into(), settings.clone());
        Some(settings)
    }

    fn options(&mut self, file: &Path) -> Option<Settings> {
        let found = self.files.find(file)?;
        let directory = found.directory.as_path();
        let text = self.files.text(&found)?;
        let config: Value = parse_to_serde_value(&text, &TSCONFIG_SYNTAX).ok()?;
        let config = config.as_object()?;
        let references = match config.get("extends") {
            None => &[],
            Some(Value::Array(references)) => references.as_slice(),
            Some(reference) => slice::from_ref(reference),
        };
        let mut result = Settings::new();
        for reference in references {
            match self.inherited(directory, reference) {
                Some(inherited) => result.extend(inherited),
                None => result = Settings::from([("outDir", None), ("rootDir", None)]),
            }
        }
        if let Some(options) = config.get("compilerOptions") {
            let options = options.as_object()?;
            for key in ["outDir", "rootDir"] {
                if let Some(value) = options.get(key) {
                    result.insert(
                        key,
                        value.as_str().map(|value| self.folder(directory, value)),
                    );
                }
            }
        }
        Some(result)
    }

    /// Merge the settings of a reference, or nothing when its possible bases differ.
    fn inherited(&mut self, directory: &Path, reference: &Value) -> Option<Settings> {
        let mut bases = self.bases(directory, reference.as_str()?)?.into_iter();
        let settings = self.read(&bases.next()?)?;
        bases
            .all(|base| self.read(&base).as_ref() == Some(&settings))
            .then_some(settings)
    }

    fn bases(&mut self, directory: &Path, reference: &str) -> Option<Vec<PathBuf>> {
        let SideFiles { tree, repo, .. } = self.files;
        let mut file = joined(directory, reference);
        let local = match self.follow {
            Follow::Shared => {
                (reference.starts_with("./") || reference.starts_with("../"))
                    && repository_path(repo, &file)
            }
            Follow::Local => reference.starts_with('.') && !matches!(reference, "." | ".."),
        };
        if local {
            if regular_file(tree, repo, &file).is_none() {
                file.as_mut_os_string().push(".json");
            }
            return repository_path(repo, &file).then(|| vec![file]);
        }
        if self.follow == Follow::Local {
            return None;
        }
        self.shared = true;
        if !workspace_extends::names_path(reference) && self.plug_and_play(directory) {
            return None;
        }
        workspace_extends::bases(self.files, reference, directory)
    }

    /// A Yarn PnP registry replaces the folder lookup of packages.
    fn plug_and_play(&self, directory: &Path) -> bool {
        let SideFiles {
            tree,
            repo,
            settings,
        } = self.files;
        [directory, &repo.join(&settings.config_directory)]
            .into_iter()
            .flat_map(Path::ancestors)
            .filter(|folder| folder.starts_with(repo))
            .any(|folder| {
                [".pnp.data.json", ".pnp.cjs", ".pnp.js"]
                    .iter()
                    .any(|name| regular_file(tree, repo, &folder.join(name)).is_some())
            })
    }

    fn folder(&self, directory: &Path, value: &str) -> PathBuf {
        if let Some(relative) = value.strip_prefix("${configDir}") {
            joined(self.package, &format!("./{relative}"))
        } else {
            joined(directory, value)
        }
    }
}

const TSCONFIG_SYNTAX: ParseOptions = ParseOptions {
    allow_comments: true,
    allow_trailing_commas: true,
    allow_loose_object_property_names: false,
    allow_missing_commas: false,
    allow_single_quoted_strings: false,
    allow_hexadecimal_numbers: false,
    allow_unary_plus_numbers: false,
    allow_bare_decimal_point_numbers: false,
    allow_non_finite_numbers: false,
    allow_extended_string_escapes: false,
};
