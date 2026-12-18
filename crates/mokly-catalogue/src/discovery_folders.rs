//! Collect directory records and place them after each configured root's walks.

use std::collections::BTreeMap;
use std::ops::RangeInclusive;
use std::path::{Path, PathBuf};

use globset::GlobSet;
use mokly_model::catalogue::SourceLocation;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::config::{relative, source_failure};
use crate::config_types::ResolvedRoot;
use crate::config_validation::invalid;
use crate::diagnostic::{Code, Issue};
use crate::discovery::{SourceFile, SourceKind};
use crate::discovery_walk::Walk;
use crate::error::{CatalogueError, Result};
use crate::folder_input::{self, FolderInput};
use crate::globs::{self, GlobSyntax};
use crate::identity::{folder_path, segment};

#[derive(Default)]
pub(crate) struct FolderRecords {
    directories: BTreeMap<PathBuf, GlobSet>,
    pending: Vec<PendingFolder>,
}

struct PendingFolder {
    directory: PathBuf,
    first_entry: usize,
    parsed: FolderInput,
}

impl FolderRecords {
    pub(crate) fn finish(
        self,
        roots: &[ResolvedRoot],
        entries: RangeInclusive<usize>,
        files: &mut [SourceFile],
        records: &mut Vec<FolderInput>,
    ) -> Result<()> {
        let mut story_owners = BTreeMap::<&Path, &ResolvedRoot>::new();
        for file in files {
            let owner = &roots[file.root_index];
            let suffix = file
                .absolute
                .strip_prefix(&owner.directory)
                .unwrap_or(&file.absolute);
            let identity = owner.identity.join(suffix);
            file.excluded = self.excludes(&identity);
            if file.excluded || file.kind != SourceKind::Stories || !owner.from_storybook_main() {
                continue;
            }
            for directory in identity.ancestors().skip(1) {
                if let Some((record, _)) = self.directories.get_key_value(directory) {
                    let deepest = story_owners.entry(record).or_insert(owner);
                    if owner.identity.starts_with(&deepest.identity) {
                        *deepest = owner;
                    }
                }
                if directory == owner.identity {
                    break;
                }
            }
        }
        let entry_directories: BTreeMap<_, _> = roots[entries]
            .iter()
            .map(|root| (root.identity.as_path(), root))
            .collect();
        for pending in self.pending {
            let directory = pending.directory.as_path();
            let root = story_owners
                .get(directory)
                .copied()
                .or_else(|| {
                    directory
                        .ancestors()
                        .find_map(|parent| entry_directories.get(parent).copied())
                })
                .unwrap_or(&roots[pending.first_entry]);
            let suffix = directory.strip_prefix(&root.identity).unwrap_or(directory);
            let path = folder_path(root, &root.directory.join(suffix));
            let source = SourceLocation {
                path: pending.parsed.record.source.path.clone(),
                line: 1,
                column: 1,
                export: None,
            };
            for name in path.split('/').filter(|name| !name.is_empty()) {
                if let Err(issue) = segment(name, fixed!("directory name"), &source) {
                    return Err(folder_error(issue));
                }
            }
            match pending.parsed.at_path(path) {
                Ok(record) => records.push(record),
                Err(issue) => return Err(folder_error(issue)),
            }
        }
        Ok(())
    }

    fn excludes(&self, path: &Path) -> bool {
        path.ancestors().skip(1).any(|directory| {
            self.directories
                .get(directory)
                .is_some_and(|globs| globs.is_match(path.strip_prefix(directory).unwrap_or(path)))
        })
    }
}

impl Walk<'_> {
    pub(crate) fn folder(&mut self, directory: &Path) -> Result<()> {
        let file = directory.join("_folder.json");
        let Some((identity, true)) = self.project_file(&file)? else {
            return Ok(());
        };
        let path = relative(&file, &self.config.repo_root);
        let bytes = match self.tree.read(&file) {
            Ok(bytes) => bytes,
            Err(error) if error.is_vanished() => return Ok(()),
            Err(error) => return Err(source_failure(&path, &error)),
        };
        let text = match String::from_utf8(bytes) {
            Ok(text) => text,
            Err(error) => {
                let (reason, line, column) =
                    match serde_json::from_slice::<serde_json::Value>(error.as_bytes()) {
                        Err(source) => (
                            MessageText::new().input(&source),
                            source.line(),
                            source.column(),
                        ),
                        Ok(_) => (
                            MessageText::from(fixed!("folder record must be UTF-8 JSON")),
                            1,
                            1,
                        ),
                    };
                let message = MessageText::new()
                    .input(&path)
                    .fixed(fixed!(": invalid JSON: "))
                    .append(reason);
                return Err(folder_error(Issue::new(Code::InvalidFolder, message).at(
                    SourceLocation {
                        path,
                        line,
                        column,
                        export: None,
                    },
                )));
            }
        };
        let parsed = match folder_input::parse(&text, &path) {
            Ok(parsed) => parsed,
            Err(issue) => return Err(folder_error(issue)),
        };
        let globs = match globs::compile(&parsed.exclude, GlobSyntax::Posix) {
            Ok(globs) => globs,
            Err(reason) => return Err(invalid(reason.text())),
        };
        let resolved_directory = identity.parent().unwrap_or(&identity).to_path_buf();
        self.folders
            .directories
            .insert(resolved_directory.clone(), globs);
        self.inventory
            .sources
            .extend([path, relative(&identity, &self.config.repo_root)]);
        self.folders.pending.push(PendingFolder {
            directory: resolved_directory,
            first_entry: self.index,
            parsed,
        });
        Ok(())
    }
}

fn folder_error(issue: Issue) -> CatalogueError {
    CatalogueError::Invalid {
        issues: vec![issue],
        warnings: Vec::new(),
    }
}
