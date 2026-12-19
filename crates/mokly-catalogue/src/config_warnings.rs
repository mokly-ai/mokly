//! Configuration-level migration warnings are emitted once during preparation.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::config::relative;
use crate::config_compiler::CompilerName;
use crate::config_parts::part_setting;
use crate::config_types::{Config, ResolvedConfig};
use crate::diagnostic::{Warning, WarningSubject};
use crate::discovery::{SourceFile, SourceKind};

/// Warn about configuration inputs that do not affect the catalogue.
pub(crate) fn collect(
    config: &ResolvedConfig,
    files: &[SourceFile],
    tree: &dyn SourceTree,
    scan: Option<fn(&str) -> bool>,
) -> Vec<Warning> {
    let path = if config.file.starts_with(&config.repo_root) {
        relative(&config.file, &config.repo_root)
    } else {
        config.file.file_name().map_or_else(
            || "mokly.config.json".into(),
            |name| name.to_string_lossy().into_owned(),
        )
    };
    let subject = WarningSubject::Configuration(path);
    let mut warnings: Vec<_> = (0..config.part_count())
        .flat_map(|part| config.part_stylesheets(part))
        .filter(|rule| has_extglob(&rule.r#match))
        .map(|rule| Warning {
            code: "stylesheet-extglob",
            subject: subject.clone(),
            message: MessageText::from(fixed!("stylesheet match \""))
                .escaped_input(&rule.r#match, Escape::QuotesAndControls)
                .fixed(fixed!(
                    "\" uses unsupported extglob syntax. Use brace alternatives such as \"{a,b}\" instead."
                )),
        })
        .collect();
    match (config.compiler(), scan) {
        (CompilerName::Vite, _) => {
            collect_vite_replaced_settings(&config.input, &subject, &mut warnings);
        }
        (CompilerName::Mokly, Some(scan)) => {
            collect_storybook_mocks(config, files, tree, scan, &subject, &mut warnings);
        }
        (CompilerName::Mokly, None) => {}
    }
    warnings
}

fn collect_storybook_mocks(
    config: &ResolvedConfig,
    files: &[SourceFile],
    tree: &dyn SourceTree,
    scan: fn(&str) -> bool,
    subject: &WarningSubject,
    warnings: &mut Vec<Warning>,
) {
    let folders: BTreeSet<_> = files
        .iter()
        .filter(|file| file.kind == SourceKind::Stories && !file.excluded)
        .map(|file| config.storybook_folder(config.part_index_for_root(file.root_index)))
        .collect();
    for folder in folders {
        let Some((preview, file)) = selected_preview(tree, &config.repo_root.join(folder)) else {
            continue;
        };
        if !file.starts_with(&config.repo_root) {
            continue;
        }
        let Ok(bytes) = tree.read_shared(&file) else {
            continue;
        };
        if std::str::from_utf8(&bytes).is_ok_and(scan) {
            warnings.push(Warning {
                code: "storybook-mock-without-vite",
                subject: subject.clone(),
                message: MessageText::from(fixed!("preview file \""))
                    .escaped_input(relative(&preview, &config.repo_root), Escape::QuotesAndControls)
                    .fixed(fixed!(
                        "\" calls sb.mock(), which has no effect without the Vite adapter. Turn on the Vite adapter, or remove the sb.mock() calls."
                    )),
            });
        }
    }
}

/// Use the same candidate order as the sidecar's preview selection.
fn selected_preview(tree: &dyn SourceTree, folder: &Path) -> Option<(PathBuf, PathBuf)> {
    [
        "js", "ts", "jsx", "tsx", "mjs", "mts", "mtsx", "cjs", "cts", "ctsx",
    ]
    .into_iter()
    .find_map(|extension| {
        let path = folder.join(format!("preview.{extension}"));
        let node = tree.project(&path).ok().flatten()?;
        (node.kind == FileKind::File).then_some((path, node.identity))
    })
}

fn collect_vite_replaced_settings(
    config: &Config,
    subject: &WarningSubject,
    warnings: &mut Vec<Warning>,
) {
    let warning = |message| Warning {
        code: "vite-replaced-setting",
        subject: subject.clone(),
        message,
    };
    let resolution = config.module_resolution.as_ref();
    let named = config.parts.is_some();
    let fields = config
        .effective_parts()
        .into_iter()
        .enumerate()
        .filter(|(_, part)| part.postcss.is_some())
        .map(|(index, _)| part_setting(named, index, fixed!("postcss")));
    for field in fields {
        warnings.push(warning(replaced_setting(field)));
    }
    for (field, present) in [
        (
            fixed!("moduleResolution.aliases"),
            resolution.is_some_and(|module| module.aliases.is_some()),
        ),
        (
            fixed!("moduleResolution.conditions"),
            resolution.is_some_and(|module| module.conditions.is_some()),
        ),
        (
            fixed!("moduleResolution.mainFields"),
            resolution.is_some_and(|module| module.main_fields.is_some()),
        ),
        (
            fixed!("moduleResolution.resolveExtensions"),
            resolution.is_some_and(|module| module.resolve_extensions.is_some()),
        ),
    ] {
        if present {
            warnings.push(warning(replaced_setting(field)));
        }
    }

    let Some(loaders) = resolution.and_then(|module| module.loaders.as_ref()) else {
        return;
    };
    let keys: Vec<_> = loaders
        .keys()
        .filter(|key| !matches!(key.as_str(), ".css" | ".module.css"))
        .collect();
    let Some((first, rest)) = keys.split_first() else {
        return;
    };
    let mut message = MessageText::from(fixed!(
        "setting \"moduleResolution.loaders\" has no effect under the Vite adapter for keys \""
    ))
    .escaped_input(first, Escape::QuotesAndControls)
    .fixed(fixed!("\""));
    for key in rest {
        message = message
            .fixed(fixed!(", \""))
            .escaped_input(key, Escape::QuotesAndControls)
            .fixed(fixed!("\""));
    }
    warnings.push(warning(message.fixed(fixed!(
        ", because the Vite setup replaces them. Remove those keys, or move them to the Vite setup."
    ))));
}

/// The warning text of one setting that the Vite setup replaces.
fn replaced_setting(setting: impl Into<MessageText>) -> MessageText {
    MessageText::from(fixed!("setting \""))
        .append(setting.into())
        .fixed(fixed!(
            "\" has no effect under the Vite adapter, because the Vite setup replaces it. Remove it, or move it to the Vite setup."
        ))
}

fn has_extglob(pattern: &str) -> bool {
    let mut characters = pattern.chars().peekable();
    while let Some(character) = characters.next() {
        match character {
            '[' => {
                if characters
                    .peek()
                    .is_some_and(|next| matches!(next, '!' | '^'))
                {
                    characters.next();
                }
                if characters.peek() == Some(&']') {
                    characters.next();
                }
                for next in characters.by_ref() {
                    if next == ']' {
                        break;
                    }
                }
            }
            '@' | '!' | '+' | '*' | '?' if characters.peek() == Some(&'(') => return true,
            _ => {}
        }
    }
    false
}
