//! Validate configured inputs and retain their source-tree identities.

use std::path::{Path, PathBuf};

use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::config::{invalid_path_text, relative};
use crate::config_compiler::CompilerConfig;
use crate::config_links;
use crate::config_paths::confined_to_repository;
use crate::config_postcss;
use crate::config_types::{ResolvedConfig, ResolvedModules};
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
    /// Normalized lexical input in the source tree.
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
        let mut postcss = None;
        if let Some(value) = &part.postcss
            && let Some(module) = config_postcss::validate_part(tree, config, part_index, value)?
        {
            postcss = Some(relative(&module.identity, &config.repo_root));
            sources.extend(module.sources());
        }
        modules.postcss_modules.push(postcss);
        let mut renderer = None;
        if let Some(path) = &part.renderer {
            let module = confined_at(
                tree,
                config,
                &config.part_setting(part_index, fixed!("renderer")),
                &config.part_local_path(part_index, path),
                path,
                false,
                LinkDiagnostic::KeepExisting,
            )?;
            renderer = Some(relative(&module.identity, &config.repo_root));
            sources.extend(module.sources());
        }
        modules.renderers.push(renderer);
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
                        let field = MessageText::from(fixed!("stylesheets["))
                            .input(rule_index)
                            .fixed(fixed!("]"));
                        let setting = config.part_setting(part_index, field);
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
            &MessageText::from(fixed!("compiler.config")),
            path,
            false,
            LinkDiagnostic::KeepExisting,
        )?;
        modules.compiler_config = Some(relative(&module.identity, &config.repo_root));
        sources.extend(module.sources());
    }
    for (index, path) in config.authored_package_roots().enumerate() {
        let setting = MessageText::from(fixed!("moduleResolution.packageRoots["))
            .input(index)
            .fixed(fixed!("]"));
        confined(tree, config, &setting, path, true, LinkDiagnostic::NameLink)?;
        if !has_manifest(tree, config, path) {
            return Err(invalid(
                setting_value(&setting, path).fixed(fixed!(" must contain package.json")),
            ));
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
                        return Err(invalid(
                            MessageText::from(fixed!("watch.rules.paths: "))
                                .input(path)
                                .fixed(fixed!(" cannot be classified safely outside repoRoot")),
                        ));
                    }
                    break;
                }
                Ok(None) => {
                    if !candidate.pop() {
                        break;
                    }
                }
                Err(error) => {
                    return Err(invalid(
                        MessageText::from(fixed!("watch.rules.paths: "))
                            .input(path)
                            .fixed(fixed!(": "))
                            .input(error.code()),
                    ));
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
    setting: &MessageText,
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
    setting: &MessageText,
    path: &Path,
    value: &str,
    directory: bool,
    link_diagnostic: LinkDiagnostic,
) -> Result<ProjectedInput> {
    if invalid_path_text(value) || value.contains(':') {
        return Err(invalid(
            setting
                .clone()
                .fixed(fixed!(": path traversal or invalid path "))
                .input(value),
        ));
    }
    let path = path.to_owned();
    let node = match tree.project(&path) {
        Ok(node) => node,
        Err(error) => {
            return Err(invalid(
                setting_value(setting, value)
                    .fixed(fixed!(": "))
                    .input(error.code()),
            ));
        }
    };
    let Some(node) = node else {
        if matches!(link_diagnostic, LinkDiagnostic::NameLink)
            && let Some(error) =
                config_links::link_error(tree, &path, &config.repo_root, setting, value)
        {
            return Err(error);
        }
        return Err(invalid(
            setting_value(setting, value).fixed(fixed!(" does not exist")),
        ));
    };
    let expected = if directory {
        FileKind::Directory
    } else {
        FileKind::File
    };
    if !confined_to_repository(&config.repo_root, &[&path, &node.identity]) {
        return Err(invalid(
            setting_value(setting, value).fixed(fixed!(" is outside repoRoot")),
        ));
    }
    if node.kind != expected {
        if matches!(link_diagnostic, LinkDiagnostic::NameLink)
            && let Some(error) =
                config_links::link_error(tree, &path, &config.repo_root, setting, value)
        {
            return Err(error);
        }
        return Err(invalid(setting_value(setting, value).fixed(if directory {
            fixed!(" must be a directory")
        } else {
            fixed!(" must be a regular file")
        })));
    }
    Ok(ProjectedInput {
        path,
        identity: node.identity,
    })
}

/// The start of a message about the value of a setting: the setting, then the
/// authored value as input.
fn setting_value(setting: &MessageText, value: &str) -> MessageText {
    setting.clone().fixed(fixed!(": ")).input(value)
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
