//! Validate configured inputs and retain their source-tree identities.

use std::path::PathBuf;

use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::config::{invalid_path_text, relative};
use crate::config_links;
use crate::config_paths::confined_to_repository;
use crate::config_postcss;
use crate::config_types::{CompilerConfig, ResolvedConfig, ResolvedModules};
use crate::config_validation::invalid;
use crate::error::Result;

/// Validated module identities and all protected authored source aliases.
#[derive(Debug)]
pub(crate) struct ValidatedInputs {
    /// Lexical paths and physical source aliases retained for protection and watching.
    pub(crate) sources: Vec<PathBuf>,
    /// Configured module identities used by render consumers.
    pub(crate) modules: ResolvedModules,
}

/// One confined lexical input and the source-tree identity it projects to.
#[derive(Debug)]
pub(crate) struct ProjectedInput {
    /// Normalized config-relative input in the source tree.
    pub(crate) path: PathBuf,
    /// Projected target inside the repository.
    pub(crate) identity: PathBuf,
}

impl ProjectedInput {
    fn sources(self) -> [PathBuf; 2] {
        [self.path, self.identity]
    }
}

/// Project configured inputs once and retain module identities with their aliases.
pub(crate) fn validate_inputs(
    tree: &dyn SourceTree,
    config: &ResolvedConfig,
) -> Result<ValidatedInputs> {
    let mut sources = Vec::new();
    let mut modules = ResolvedModules::default();
    for (part_index, part) in config.parts().into_iter().enumerate() {
        if let Some(module) = config_postcss::validate_part(tree, config, part_index)? {
            if modules.postcss.is_none() {
                modules.postcss = Some(relative(&module.identity, &config.repo_root));
            }
            sources.extend(module.sources());
        }
        if let Some(path) = &part.renderer {
            let setting = if config.input.parts.is_some() {
                format!("parts[{part_index}].renderer")
            } else {
                "renderer".into()
            };
            let module = confined_at(
                tree,
                config,
                &setting,
                &config.part_local_path(part_index, path),
                path,
                false,
                LinkDiagnostic::KeepExisting,
            )?;
            if modules.renderer.is_none() {
                modules.renderer = Some(relative(&module.identity, &config.repo_root));
            }
            sources.extend(module.sources());
        }
        for (rule_index, rule) in part.stylesheets.iter().flatten().enumerate() {
            for list in [
                &rule.stylesheets,
                rule.light_stylesheets.as_ref().unwrap_or(&Vec::new()),
                rule.dark_stylesheets.as_ref().unwrap_or(&Vec::new()),
            ] {
                for path in list {
                    if !path.starts_with('$')
                        && !path.starts_with("https://")
                        && !path.starts_with("http://")
                    {
                        let setting = if config.input.parts.is_some() {
                            format!("parts[{part_index}].stylesheets[{rule_index}]")
                        } else {
                            format!("stylesheets[{rule_index}]")
                        };
                        sources.extend(
                            confined_at(
                                tree,
                                config,
                                &setting,
                                &config.part_local_path(part_index, path),
                                path,
                                false,
                                LinkDiagnostic::KeepExisting,
                            )?
                            .sources(),
                        );
                    }
                }
            }
        }
    }
    if let Some(CompilerConfig::Options(options)) = &config.input.compiler
        && let Some(path) = &options.config
    {
        let module = confined(
            tree,
            config,
            "compiler.config",
            path,
            false,
            LinkDiagnostic::KeepExisting,
        )?;
        modules.compiler_config = Some(relative(&module.identity, &config.repo_root));
        sources.extend(module.sources());
    }
    for (index, path) in config.authored_package_roots().enumerate() {
        confined(
            tree,
            config,
            &format!("moduleResolution.packageRoots[{index}]"),
            path,
            true,
            LinkDiagnostic::NameLink,
        )?;
        if !has_manifest(tree, config, path) {
            return Err(invalid(format!(
                "moduleResolution.packageRoots[{index}]: {path} must contain package.json"
            )));
        }
    }
    for path in config
        .input
        .watch
        .iter()
        .flat_map(|watch| watch.rules.iter().flatten())
        .flat_map(|rule| &rule.paths)
    {
        let prefix: String = path
            .chars()
            .take_while(|c| !matches!(c, '*' | '?' | '[' | '{'))
            .collect();
        let mut candidate = config.repo_root.join(prefix);
        loop {
            match tree.project(&candidate) {
                Ok(Some(node)) => {
                    if !confined_to_repository(&config.repo_root, &[&candidate, &node.identity]) {
                        return Err(invalid(format!(
                            "watch.rules.paths: {path} cannot be classified safely outside repoRoot"
                        )));
                    }
                    break;
                }
                Ok(None) => {
                    if !candidate.pop() {
                        break;
                    }
                }
                Err(error) => {
                    return Err(invalid(format!(
                        "watch.rules.paths: {path}: {}",
                        error.code()
                    )));
                }
            }
        }
    }
    Ok(ValidatedInputs { sources, modules })
}

/// Only package roots name unresolved links in validation diagnostics.
#[derive(Clone, Copy)]
enum LinkDiagnostic {
    /// Keep the existing messages for renderer modules and local stylesheets.
    KeepExisting,
    /// Name the unresolved link when a package root fails validation.
    NameLink,
}

fn confined(
    tree: &dyn SourceTree,
    config: &ResolvedConfig,
    setting: &str,
    value: &str,
    directory: bool,
    link_diagnostic: LinkDiagnostic,
) -> Result<ProjectedInput> {
    confined_at(
        tree,
        config,
        setting,
        &config.local_path(value),
        value,
        directory,
        link_diagnostic,
    )
}

fn confined_at(
    tree: &dyn SourceTree,
    config: &ResolvedConfig,
    setting: &str,
    path: &std::path::Path,
    value: &str,
    directory: bool,
    link_diagnostic: LinkDiagnostic,
) -> Result<ProjectedInput> {
    if invalid_path_text(value) || value.contains(':') {
        return Err(invalid(format!(
            "{setting}: path traversal or invalid path {value}"
        )));
    }
    let path = path.to_owned();
    let node = match tree.project(&path) {
        Ok(node) => node,
        Err(error) => return Err(invalid(format!("{setting}: {value}: {}", error.code()))),
    };
    let Some(node) = node else {
        if matches!(link_diagnostic, LinkDiagnostic::NameLink)
            && let Some(error) =
                config_links::link_error(tree, &path, &config.repo_root, setting, value)
        {
            return Err(error);
        }
        return Err(invalid(format!("{setting}: {value} does not exist")));
    };
    let expected = if directory {
        FileKind::Directory
    } else {
        FileKind::File
    };
    if !confined_to_repository(&config.repo_root, &[&path, &node.identity]) {
        return Err(invalid(format!("{setting}: {value} is outside repoRoot")));
    }
    if node.kind != expected {
        if matches!(link_diagnostic, LinkDiagnostic::NameLink)
            && let Some(error) =
                config_links::link_error(tree, &path, &config.repo_root, setting, value)
        {
            return Err(error);
        }
        return Err(invalid(format!(
            "{setting}: {value} must be a {}",
            if directory {
                "directory"
            } else {
                "regular file"
            }
        )));
    }
    Ok(ProjectedInput {
        path,
        identity: node.identity,
    })
}

/// The normalized root needs `package.json`. A symbolic link before `..` in
/// the authored spelling does not change which directory that is.
fn has_manifest(tree: &dyn SourceTree, config: &ResolvedConfig, value: &str) -> bool {
    matches!(
        tree.project(&config.local_path(value).join("package.json")),
        Ok(Some(node)) if node.kind == FileKind::File
    )
}

#[cfg(test)]
#[path = "_tests_/package_roots_tests.rs"]
mod package_roots_tests;
