//! Lexical and projected output boundaries pinned for the whole transaction.

use std::path::{Path, PathBuf};

use mokly_catalogue::config::normalize;
use mokly_catalogue::config_types::ResolvedConfig;

use crate::error::{Error, Result};
use crate::filesystem::{Entry, Files};

/// Source and runtime locations that no output may replace.
#[derive(Clone, Debug)]
pub struct Boundary {
    /// Repository root for build, private parent for publish. The caller made it, so an
    /// absent one is refused and never made again.
    pub allowed: PathBuf,
    /// Lexical spelling of the allowed root when reached through an alias.
    pub lexical_allowed: Option<PathBuf>,
    /// Source roots cannot contain or be contained by an output.
    pub roots: Vec<PathBuf>,
    /// Inventoried inputs and package runtime paths cannot be contained by output.
    pub inputs: Vec<PathBuf>,
}

impl Boundary {
    /// Initial protections before catalogue preparation adds its complete input set.
    pub fn catalogue(config: &ResolvedConfig, allowed: PathBuf) -> Self {
        let mut inputs = config.authored_inputs.clone();
        inputs.push(config.file.clone());
        inputs.push(config.repo_root.join("package.json"));
        for root in config.package_roots() {
            inputs.push(config.repo_root.join(root).join("package.json"));
        }
        inputs.extend(
            config
                .roots
                .iter()
                .filter(|root| root.pending_storybook())
                .map(|root| root.directory.clone()),
        );
        Self {
            allowed,
            lexical_allowed: None,
            roots: config
                .roots
                .iter()
                .filter(|root| !root.pending_storybook())
                .flat_map(|root| [root.directory.clone(), root.identity.clone()])
                .collect(),
            inputs,
        }
    }

    /// Add the roots and the read files of the evaluated Storybook main files.
    pub fn protect_storybook(&mut self, config: &ResolvedConfig) {
        self.roots.extend(
            config
                .roots
                .iter()
                .filter(|root| root.from_storybook_main())
                .flat_map(|root| [root.directory.clone(), root.identity.clone()]),
        );
        self.inputs.extend(
            config.authored_inputs.iter().cloned().chain(
                config
                    .storybook_read_paths()
                    .map(|path| config.repo_root.join(path)),
            ),
        );
    }
}

/// Resolve --out against the configuration directory; the default uses the repository.
pub fn output(config: &ResolvedConfig, requested: Option<&Path>) -> PathBuf {
    normalize(&requested.map_or_else(
        || config.repo_root.join("mokly-static"),
        |path| config.file.parent().unwrap_or(&config.repo_root).join(path),
    ))
}

pub(crate) fn validate(
    files: &dyn Files,
    requested: &Path,
    boundary: &Boundary,
) -> Result<PathBuf> {
    let lexical = normalize(requested);
    let real = files.project(&lexical)?;
    let allowed = files.project(&boundary.allowed)?;
    let lexical_allowed = boundary
        .lexical_allowed
        .as_ref()
        .unwrap_or(&boundary.allowed);
    if !lexical.is_absolute()
        || lexical == *lexical_allowed
        || !lexical.starts_with(lexical_allowed)
        || real == allowed
        || !real.starts_with(&allowed)
        || !matches!(files.entry(&allowed)?, Some(Entry::Directory(_)))
        || matches!(files.entry(&lexical)?, Some(Entry::Unsafe | Entry::File(_)))
    {
        return Err(Error::Destination {
            path: lexical.clone(),
        });
    }
    for (path, allowed_root) in [(&lexical, lexical_allowed), (&real, &allowed)] {
        if path
            .strip_prefix(allowed_root)
            .unwrap_or(path)
            .components()
            .any(|part| {
                matches!(
                    part.as_os_str().to_str(),
                    Some(".git" | "node_modules" | ".mokly-export-reservations")
                )
            })
        {
            return Err(Error::Destination {
                path: lexical.clone(),
            });
        }
        for root in &boundary.roots {
            let projected = files.project(root)?;
            if [root, &projected]
                .iter()
                .any(|root| path.starts_with(root) || root.starts_with(path))
            {
                return Err(Error::Destination {
                    path: lexical.clone(),
                });
            }
        }
        for input in &boundary.inputs {
            if input.starts_with(path) || files.project(input)?.starts_with(path) {
                return Err(Error::Destination {
                    path: lexical.clone(),
                });
            }
        }
    }
    Ok(real)
}

/// Returns the missing directories down to a path, the deepest one first. A link or a
/// file in place of a directory is refused.
pub(crate) fn missing<'a>(files: &dyn Files, path: &'a Path) -> Result<Vec<&'a Path>> {
    let mut missing = Vec::new();
    for path in path.ancestors() {
        match files.entry(path)? {
            Some(Entry::Directory(_)) => break,
            Some(_) => return Err(Error::Unexpected { path: path.into() }),
            None => missing.push(path),
        }
    }
    Ok(missing)
}

/// Makes the missing directories from `root` down to a path. An absent root is refused
/// and never made again, also when it goes away while the directories are made.
pub(crate) fn directories(files: &dyn Files, root: &Path, path: &Path) -> Result<()> {
    let missing = missing(files, path)?;
    if missing.last().is_some_and(|top| root.starts_with(top)) {
        return Err(Error::Destination { path: root.into() });
    }
    for path in missing.into_iter().rev() {
        match files.mkdir(path) {
            Ok(()) => {}
            Err(_) if matches!(files.entry(path)?, Some(Entry::Directory(_))) => {}
            Err(error) => return Err(error),
        }
    }
    Ok(())
}

#[cfg(test)]
#[path = "_tests_/catalogue_boundary_tests.rs"]
mod catalogue_boundary_tests;
