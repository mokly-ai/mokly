//! Discover the project, package, and package manager from the config path.

#[cfg(unix)]
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};

use mokly_catalogue::config::normalize;
use mokly_cli::fixed;
use mokly_cli::redaction::Fixed;
use mokly_git::command::{
    DEFAULT_OUTPUT_LIMIT, DEFAULT_STDERR_LIMIT, ProcessMode, Request, Runner,
};

use super::error::{InitError, PathProblem};
use super::files::{Files, Target};

pub(super) const DEFAULT_CONFIG: &str = "mokly.config.json";
/// Package manifest name shared by discovery and workspace metadata.
pub(super) const MANIFEST: &str = "package.json";

/// Places used by the setup plan.
pub struct Places {
    pub(super) root: PathBuf,
    pub(super) directory: PathBuf,
    pub(super) config: Target,
    pub(super) package: Target,
    pub(super) manager: PackageManager,
    /// Default direct-dependency installation directory for the generated schema.
    pub(super) schema_package: PathBuf,
}

/// Workspace and package discovery boundary.
#[cfg_attr(test, unimock::unimock(api = LocateMock))]
pub(crate) trait Locate: Send + Sync {
    /// Find the project from the requested configuration path.
    fn locate(&self, cwd: &Path, config: Option<&str>) -> Result<Places, InitError>;
}

/// Discover the workspace through a read-only Git command and file probes.
pub(crate) struct Project<'a> {
    pub(crate) files: &'a dyn Files,
    pub(crate) git: &'a dyn Runner,
}

impl Locate for Project<'_> {
    fn locate(&self, cwd: &Path, config: Option<&str>) -> Result<Places, InitError> {
        let config = normalize(&cwd.join(config.unwrap_or(DEFAULT_CONFIG)));
        let Some(directory) = config.parent() else {
            return Err(InitError::path(&config, PathProblem::File));
        };
        let existing = self.files.nearest_directory(directory)?;
        let anchor = checkout_anchor(self.files, &existing)?;
        let root = match self.git_root(anchor) {
            Some(root) => self.files.canonicalize(&root)?,
            None if anchor != existing => {
                return Err(InitError::path(&config, PathProblem::Outside));
            }
            None => directory.into(),
        };
        let config = self.files.check(&root, &config)?;
        let package = self.package(directory, &root)?;
        let (manager, lockfile) = PackageManager::detect(self.files, &package.path, &root);
        let schema_package = if config.exists {
            package.path.parent().unwrap_or(&root).to_owned()
        } else {
            self.schema_package(manager, lockfile.as_deref(), &package.path, &root)
        };
        Ok(Places {
            root,
            directory: directory.into(),
            config,
            package,
            manager,
            schema_package,
        })
    }
}

/// A directory alias cannot select a checkout outside its containing tree.
fn checkout_anchor<'a>(files: &dyn Files, directory: &'a Path) -> Result<&'a Path, InitError> {
    for ancestor in directory.ancestors() {
        if files.canonicalize(ancestor)? == ancestor {
            return Ok(ancestor);
        }
    }
    Err(InitError::path(directory, PathProblem::Outside))
}

impl Project<'_> {
    fn git_root(&self, directory: &Path) -> Option<PathBuf> {
        let result = self
            .git
            .run(&Request {
                process_mode: ProcessMode::PlainGroup,
                directory: directory.into(),
                args: ["rev-parse", "--show-toplevel"].map(Into::into).into(),
                stdin: Vec::new(),
                output_limit: DEFAULT_OUTPUT_LIMIT,
                stderr_limit: DEFAULT_STDERR_LIMIT,
            })
            .ok()?;
        let path = result.stdout.strip_suffix(b"\n")?;
        #[cfg(unix)]
        let path = Path::new(std::ffi::OsStr::from_bytes(path));
        #[cfg(not(unix))]
        let path = Path::new(str::from_utf8(path.strip_suffix(b"\r").unwrap_or(path)).ok()?);
        path.is_absolute().then(|| path.to_owned())
    }

    fn package(&self, directory: &Path, root: &Path) -> Result<Target, InitError> {
        for ancestor in directory
            .ancestors()
            .take_while(|path| path.starts_with(root))
        {
            let candidate = self.files.check(root, &ancestor.join(MANIFEST))?;
            if candidate.exists {
                return Ok(candidate);
            }
        }
        Err(InitError::PackageMissing {
            path: directory.join(MANIFEST),
        })
    }
}

/// Supported package managers in the order used to break a lockfile tie.
#[derive(Clone, Copy, Debug)]
pub(crate) enum PackageManager {
    Bun,
    Pnpm,
    Yarn,
    Npm,
}

impl PackageManager {
    fn detect(files: &dyn Files, package: &Path, root: &Path) -> (Self, Option<PathBuf>) {
        for directory in package
            .ancestors()
            .skip(1)
            .take_while(|path| path.starts_with(root))
        {
            for (manager, lockfiles) in [
                (Self::Bun, &["bun.lock", "bun.lockb"][..]),
                (Self::Pnpm, &["pnpm-lock.yaml"][..]),
                (Self::Yarn, &["yarn.lock"][..]),
                (Self::Npm, &["package-lock.json", "npm-shrinkwrap.json"][..]),
            ] {
                if let Some(lockfile) = lockfiles
                    .iter()
                    .map(|file| directory.join(file))
                    .find(|file| files.is_file(file))
                {
                    return (manager, Some(lockfile));
                }
            }
        }
        (Self::Npm, None)
    }

    pub(crate) fn name(self) -> Fixed {
        match self {
            Self::Bun => fixed!("bun"),
            Self::Pnpm => fixed!("pnpm"),
            Self::Yarn => fixed!("yarn"),
            Self::Npm => fixed!("npm"),
        }
    }
}
