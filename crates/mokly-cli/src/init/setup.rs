//! Plan the complete write set before applying it and reporting its result.

use std::path::Path;

use mokly_cli::grammar::Init;

use super::contents::{self, AGENT_SKILL, AGENTS, CLAUDE_SKILL, IGNORE};
use super::error::{InitError, PathProblem};
use super::files::{Files, Target};
use super::manifest::PackageJson;
use super::paths::between;
use super::places::{Locate, PackageManager};

/// Install one setup using only the supplied project and file boundaries.
pub(crate) trait Setup: Send + Sync {
    /// Check every path before writing the planned files.
    fn run(&self, cwd: &Path, options: &Init, packaged_skill: &Path) -> Result<Outcome, InitError>;
}

/// Composition of discovery with setup file operations.
pub(crate) struct Installer<'a> {
    pub(crate) files: &'a dyn Files,
    pub(crate) locate: &'a dyn Locate,
}

/// Reported files and next steps, with paths relative to the invocation.
pub(crate) struct Outcome {
    pub(crate) files: Vec<FileOutcome>,
    pub(crate) manager: PackageManager,
    pub(crate) package: String,
    pub(crate) skill: Option<String>,
    pub(crate) block_warning: Option<String>,
}

/// The path of a setup file and whether this invocation changed it.
pub(crate) struct FileOutcome {
    pub(crate) path: String,
    pub(crate) wrote: bool,
}

impl Setup for Installer<'_> {
    fn run(&self, cwd: &Path, options: &Init, packaged_skill: &Path) -> Result<Outcome, InitError> {
        let places = self.locate.locate(cwd, options.config.as_deref())?;
        let package_dir = places.package.path.parent().unwrap_or(&places.directory);
        let package_bytes = self.files.read(&places.package.destination)?;
        let package = PackageJson::parse(&package_bytes, &places.package.path)?;
        let mut result = Outcome {
            files: Vec::new(),
            manager: places.manager,
            package: between(package_dir, cwd)?,
            skill: None,
            block_warning: None,
        };
        let mut plan = Plan::new(cwd, &places.root, self.files);
        let config = &places.config.path;
        let existing_config = places.config.exists;
        let config_bytes = if existing_config {
            None
        } else {
            let directory = places
                .config
                .destination
                .parent()
                .unwrap_or(&places.directory);
            Some(contents::config(
                directory,
                &places.schema_package,
                &places.root,
            )?)
        };
        plan.add(places.config.clone(), None, config_bytes, true)?;
        if !existing_config {
            let (name, contents) =
                contents::screen(options.screen.unwrap_or_else(|| package.screen()));
            let file = self
                .files
                .check(&places.root, &places.directory.join(name))?;
            let missing = !file.exists;
            plan.add(file, None, missing.then(|| contents.to_vec()), missing)?;
        }
        let ignore = self.files.check(&places.root, &places.root.join(IGNORE))?;
        let before = self.read_if_present(&ignore)?;
        let after = contents::ignore(before.as_deref().unwrap_or_default());
        plan.add(ignore, before, Some(after), true)?;
        let updated = package.update(package_dir, config)?;
        plan.add(places.package, Some(package_bytes), Some(updated), true)?;
        if !options.no_agent_files {
            let skill = self.files.read(packaged_skill)?;
            for destination in [AGENT_SKILL, CLAUDE_SKILL] {
                let file = self
                    .files
                    .check(&places.root, &places.root.join(destination))?;
                let before = self.read_if_present(&file)?;
                plan.add(file, before, Some(skill.clone()), true)?;
            }
            let file = self.files.check(&places.root, &places.root.join(AGENTS))?;
            let before = self.read_if_present(&file)?;
            let after = contents::agents(before.as_deref().unwrap_or_default());
            if after.is_none() {
                result.block_warning = Some(between(&file.path, cwd)?);
            }
            plan.add(file, before, after, true)?;
            result.skill = Some(between(&places.root.join(AGENT_SKILL), cwd)?);
        }
        result.files = plan.apply(!existing_config)?;
        Ok(result)
    }
}

impl Installer<'_> {
    fn read_if_present(&self, target: &Target) -> Result<Option<Vec<u8>>, InitError> {
        target
            .exists
            .then(|| self.files.read(&target.destination))
            .transpose()
    }
}

struct Plan<'a> {
    cwd: &'a Path,
    root: &'a Path,
    files: &'a dyn Files,
    entries: Vec<Entry>,
}

struct Entry {
    target: Target,
    before: Option<Vec<u8>>,
    after: Option<Vec<u8>>,
    report: Option<FileOutcome>,
}

impl<'a> Plan<'a> {
    fn new(cwd: &'a Path, root: &'a Path, files: &'a dyn Files) -> Self {
        Self {
            cwd,
            root,
            files,
            entries: Vec::new(),
        }
    }

    fn add(
        &mut self,
        target: Target,
        before: Option<Vec<u8>>,
        after: Option<Vec<u8>>,
        report: bool,
    ) -> Result<(), InitError> {
        let after = after.filter(|bytes| Some(bytes) != before.as_ref());
        for entry in &self.entries {
            let other = &entry.target.destination;
            let same_write = *other == target.destination && after == entry.after;
            if !same_write
                && (other.starts_with(&target.destination) || target.destination.starts_with(other))
            {
                return Err(InitError::path(
                    &target.path,
                    PathProblem::Overlap(entry.target.path.clone()),
                ));
            }
        }
        let report = if report {
            Some(FileOutcome {
                path: between(&target.path, self.cwd)?,
                wrote: false,
            })
        } else {
            None
        };
        self.entries.push(Entry {
            target,
            before,
            after,
            report,
        });
        Ok(())
    }

    fn apply(mut self, screen: bool) -> Result<Vec<FileOutcome>, InitError> {
        // Install the screen before the config so a retry can still create it.
        // The report always keeps the order of the contract's write set.
        if screen {
            self.entries.swap(0, 1);
        }
        for entry in &mut self.entries {
            if let Some(after) = &entry.after {
                let wrote =
                    self.files
                        .replace(self.root, &entry.target, entry.before.as_deref(), after)?;
                if let Some(report) = &mut entry.report {
                    report.wrote = wrote;
                }
            }
        }
        if screen {
            self.entries.swap(0, 1);
        }
        Ok(self
            .entries
            .into_iter()
            .filter_map(|entry| entry.report)
            .collect())
    }
}

#[cfg(test)]
#[path = "_tests_/setup_tests.rs"]
mod setup_tests;
