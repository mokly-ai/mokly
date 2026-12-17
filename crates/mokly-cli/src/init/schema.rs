//! Locate the shipped schema under the detected manager's default installation.

use std::path::{Path, PathBuf};

use mokly_catalogue::globs::{self, GlobSyntax};
use serde_json::{Deserializer, value::RawValue};

use super::manifest_edit::Object;
use super::paths::between;
use super::places::{MANIFEST, PackageManager, Project};

impl Project<'_> {
    /// Find the default installation directory of the package's direct dependencies.
    pub(super) fn schema_package(
        &self,
        manager: PackageManager,
        lockfile: Option<&Path>,
        manifest: &Path,
        root: &Path,
    ) -> PathBuf {
        let package = manifest.parent().unwrap_or(root);
        let hoists = match manager {
            PackageManager::Pnpm => false,
            PackageManager::Bun => lockfile
                .and_then(|path| self.schema_bytes(root, path))
                .is_some_and(|bytes| bun_config_version(&bytes).unwrap_or(0) == 0),
            PackageManager::Npm | PackageManager::Yarn => true,
        };
        if !hoists {
            return package.into();
        }
        let directories: Vec<_> = match lockfile {
            Some(path) => path.parent().into_iter().collect(),
            None => package
                .ancestors()
                .skip(1)
                .take_while(|directory| directory.starts_with(root))
                .collect(),
        };
        for directory in directories {
            let Some(bytes) = self.schema_bytes(root, &directory.join(MANIFEST)) else {
                continue;
            };
            let Ok(source) = str::from_utf8(&bytes) else {
                continue;
            };
            let Ok(object) = Object::parse(source) else {
                continue;
            };
            let Some(patterns) = object.strings("workspaces").or_else(|| {
                object
                    .section("workspaces")
                    .ok()
                    .flatten()?
                    .strings("packages")
            }) else {
                continue;
            };
            let Ok(relative) = between(package, directory) else {
                continue;
            };
            if member(&patterns, &relative) {
                return directory.into();
            }
        }
        package.into()
    }

    fn schema_bytes(&self, root: &Path, path: &Path) -> Option<Vec<u8>> {
        let file = self.files.check(root, path).ok()?;
        file.exists
            .then(|| self.files.read(&file.destination).ok())
            .flatten()
    }
}

fn member(patterns: &[String], package: &str) -> bool {
    let mut included = false;
    for pattern in patterns {
        let (exclude, pattern) = match pattern.strip_prefix('!') {
            Some(pattern) => (true, pattern),
            None => (false, pattern.as_str()),
        };
        let pattern = pattern.trim_start_matches("./").trim_end_matches('/');
        let matches = globs::compile(&[pattern], GlobSyntax::Storybook)
            .is_ok_and(|set| set.is_match(package));
        if matches {
            if exclude {
                return false;
            }
            included = true;
        }
    }
    included
}

/// Bun writes scalar metadata before its JSONC workspace and package tables.
fn bun_config_version(bytes: &[u8]) -> Option<u64> {
    let mut source = str::from_utf8(bytes).ok()?.trim_start().strip_prefix('{')?;
    loop {
        let mut keys = Deserializer::from_str(source).into_iter::<String>();
        let key = keys.next()?.ok()?;
        source = source[keys.byte_offset()..]
            .trim_start()
            .strip_prefix(':')?;
        let mut values = Deserializer::from_str(source).into_iter::<&RawValue>();
        let value = values.next()?.ok()?;
        if key == "configVersion" {
            return serde_json::from_str(value.get()).ok();
        }
        source = source[values.byte_offset()..]
            .trim_start()
            .strip_prefix(',')?;
    }
}
