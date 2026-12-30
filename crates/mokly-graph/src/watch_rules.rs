//! Additional watch rules contribute content inputs without broadening public files.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use globset::GlobBuilder;
use mokly_catalogue::config_types::{ResolvedConfig, WatchAction};
use mokly_catalogue::protection::{ProtectedBy, SourcePolicy};
use mokly_model::fixed;
use mokly_model::material::digest;
use mokly_model::output::reservation::is_reservation_name;
use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::error::{InternalError, Result, invalid};

/// Digest the files that the first matching watch rule marks for rebuild or reload.
/// Watch globs keep `*` in one path segment and turn off backslash escaping on every
/// platform, because globset's default for it differs between Unix and Windows.
pub(crate) fn inputs(
    config: &ResolvedConfig,
    tree: &dyn SourceTree,
    sources: &[String],
) -> Result<(String, String)> {
    let mut rebuild = BTreeMap::new();
    let mut reload = BTreeMap::new();
    let configured = matches(config, tree, sources, false, |action, name, path| {
        let target = match action {
            WatchAction::Ignore => return,
            WatchAction::Rebuild => &mut rebuild,
            WatchAction::Reload => &mut reload,
        };
        let hash = tree.digest(path).ok().unwrap_or_default();
        target.insert(name, hash);
    })?;
    if !configured {
        return Ok((String::new(), String::new()));
    }
    Ok((
        digest(format!("{rebuild:?}").as_bytes()),
        digest(format!("{reload:?}").as_bytes()),
    ))
}

/// Match additional setup inputs outside the known source inventory.
pub fn rebuild_files(
    config: &ResolvedConfig,
    tree: &dyn SourceTree,
    sources: &[String],
) -> Vec<String> {
    let mut files = Vec::new();
    let result = matches(config, tree, sources, true, |action, name, _| {
        if action == WatchAction::Rebuild {
            files.push(name);
        }
    });
    if result.is_err() {
        // Generation preparation owns the watch rule diagnostics.
        return Vec::new();
    }
    files.sort();
    files
}

fn matches(
    config: &ResolvedConfig,
    tree: &dyn SourceTree,
    sources: &[String],
    rebuild_only: bool,
    mut record: impl FnMut(WatchAction, String, &Path),
) -> Result<bool> {
    let mut rules = Vec::new();
    for rule in config
        .input
        .watch
        .as_ref()
        .and_then(|watch| watch.rules.as_ref())
        .into_iter()
        .flatten()
    {
        for pattern in &rule.paths {
            let glob = GlobBuilder::new(pattern)
                .literal_separator(true)
                .backslash_escape(false)
                .build()
                .expect("watch rule globs were validated when loading the configuration")
                .compile_matcher();
            rules.push((rule.action, glob));
        }
    }
    if rules.is_empty()
        || rebuild_only
            && !rules
                .iter()
                .any(|(action, _)| *action == WatchAction::Rebuild)
    {
        return Ok(false);
    }
    let policy = match SourcePolicy::new(config, &[]) {
        Ok(policy) => policy,
        Err(source) => {
            return Err(InternalError::Provider {
                source: Box::new(source),
            }
            .into());
        }
    };
    let sources: BTreeSet<_> = sources.iter().map(String::as_str).collect();
    let configured: BTreeSet<_> = config
        .authored_inputs
        .iter()
        .chain([&config.file])
        .map(|path| path.as_path())
        .collect();
    let mut pending = vec![config.repo_root.clone()];
    while let Some(directory) = pending.pop() {
        let children = match tree.children(&directory) {
            Ok(children) => children,
            Err(source) if source.is_vanished() => continue,
            Err(_) => {
                return Err(invalid(
                    "watch.rules",
                    fixed!("watch inputs could not be read"),
                ));
            }
        };
        for child in children {
            let path = directory.join(&child.name);
            if child.kind == FileKind::Directory {
                if !matches!(
                    child.name.as_str(),
                    ".git"
                        | "node_modules"
                        | "dist"
                        | "coverage"
                        | "target"
                        | "test-results"
                        | "playwright-report"
                        | ".context"
                        | "mokly-static"
                ) && !is_reservation_name(&child.name)
                {
                    pending.push(path);
                }
                continue;
            }
            if child.kind != FileKind::File {
                continue;
            }
            let Ok(relative) = path.strip_prefix(&config.repo_root) else {
                continue;
            };
            let name = relative.to_string_lossy().replace('\\', "/");
            if configured.contains(path.as_path())
                || sources.contains(name.as_str())
                || matches!(
                    policy.denial(&name, None),
                    Some(ProtectedBy::RootMatch { .. })
                )
            {
                continue;
            }
            let Some((action, _)) = rules.iter().find(|(_, glob)| glob.is_match(relative)) else {
                continue;
            };
            record(*action, name, &path);
        }
    }
    Ok(true)
}

#[cfg(test)]
#[path = "_tests_/watch_rules_tests.rs"]
mod watch_rules_tests;
