//! Confinement checks for the local references of a Bun text lockfile.
//!
//! `bun.lock` is JSON with comments and trailing commas. Each `workspaces`
//! key is a workspace folder, and the dependency values of that workspace
//! keep the manifest specifications of its folder. Every other path resolves
//! from the lockfile folder. The first item of each `packages` value is
//! `name@resolution`, and the install reads the folder or archive of a
//! `file:`, `workspace:`, tarball, or `link:` resolution. Bun writes the
//! folder of a `link:` resolution as a `./` or `../` path. Any other `link:`
//! value names a package that `bun link` registered, which Bun reads from its
//! global folder, outside the repository. The `patchedDependencies` values
//! are patch files, and the `overrides`, `catalog`, and `catalogs` values are
//! specifications. A repeated property name is checked each time, and bytes
//! that do not parse fall back, after a byte-order mark is removed.

use jsonc_parser::ast::{ObjectProp, Value};
use jsonc_parser::{CollectOptions, ParseOptions, parse_to_ast};

use crate::error::{Error, Result};
use crate::local_specifications;
use crate::manifest;

/// The workspace fields whose values are dependency specifications.
const SECTIONS: [&str; 4] = [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
];

/// Check the local references of the `bun.lock` bytes read from `path`.
pub(crate) fn validate(bytes: &[u8], path: &str) -> Result<()> {
    let bytes = bytes.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(bytes);
    let lockfile = Lockfile {
        path,
        folder: path
            .rsplit_once('/')
            .map(|(parent, _)| parent)
            .unwrap_or(""),
    };
    let Ok(text) = str::from_utf8(bytes) else {
        return Err(lockfile.invalid());
    };
    let Ok(parsed) = parse_to_ast(text, &CollectOptions::default(), &ParseOptions::default())
    else {
        return Err(lockfile.invalid());
    };
    let Some(root) = parsed.value else {
        return Err(lockfile.invalid());
    };
    for property in lockfile.properties(&root)? {
        match property.name.as_str() {
            "workspaces" => lockfile.workspaces(&property.value)?,
            "packages" => lockfile.packages(&property.value)?,
            "patchedDependencies" => {
                for patch in lockfile.properties(&property.value)? {
                    manifest::target(lockfile.folder, lockfile.text(&patch.value)?)?;
                }
            }
            "overrides" | "catalog" | "catalogs" => lockfile.specifications(&property.value)?,
            _ => {}
        }
    }
    Ok(())
}

struct Lockfile<'a> {
    path: &'a str,
    folder: &'a str,
}

impl Lockfile<'_> {
    fn invalid(&self) -> Error {
        Error::InvalidInput {
            path: self.path.into(),
        }
    }

    fn properties<'v, 'i>(&self, value: &'v Value<'i>) -> Result<&'v [ObjectProp<'i>]> {
        match value {
            Value::Object(object) => Ok(&object.properties),
            _ => Err(self.invalid()),
        }
    }

    fn text<'v>(&self, value: &'v Value<'_>) -> Result<&'v str> {
        match value {
            Value::StringLit(literal) => Ok(&literal.value),
            _ => Err(self.invalid()),
        }
    }

    fn workspaces(&self, value: &Value<'_>) -> Result<()> {
        for workspace in self.properties(value)? {
            let folder = match workspace.name.as_str() {
                "" => self.folder.to_owned(),
                name => manifest::target(self.folder, name)?,
            };
            for field in self.properties(&workspace.value)? {
                if !SECTIONS.contains(&field.name.as_str()) {
                    continue;
                }
                for dependency in self.properties(&field.value)? {
                    let value = self.text(&dependency.value)?;
                    local_specifications::validate(value, &folder, self.folder)?;
                }
            }
        }
        Ok(())
    }

    fn packages(&self, value: &Value<'_>) -> Result<()> {
        for package in self.properties(value)? {
            let Value::Array(items) = &package.value else {
                return Err(self.invalid());
            };
            let Some(entry) = items.elements.first() else {
                return Err(self.invalid());
            };
            self.resolution(self.text(entry)?)?;
        }
        Ok(())
    }

    /// Check the resolution of one `name@resolution` package entry.
    fn resolution(&self, entry: &str) -> Result<()> {
        let value = entry
            .strip_prefix('@')
            .unwrap_or(entry)
            .split_once('@')
            .map_or(entry, |(_, resolution)| resolution);
        if let Some(folder) = value.strip_prefix("workspace:") {
            manifest::target(self.folder, folder)?;
            return Ok(());
        }
        if let Some(folder) = value.strip_prefix("link:") {
            if !folder.starts_with("./") && !folder.starts_with("../") {
                return Err(Error::LocalOutside {
                    path: value.to_owned(),
                });
            }
            manifest::target(self.folder, folder)?;
            return Ok(());
        }
        local_specifications::validate(value, self.folder, self.folder)
    }

    /// Check every string below `value` as a specification of the lockfile folder.
    fn specifications(&self, value: &Value<'_>) -> Result<()> {
        match value {
            Value::StringLit(literal) => {
                local_specifications::validate(&literal.value, self.folder, self.folder)
            }
            Value::Object(object) => object
                .properties
                .iter()
                .try_for_each(|property| self.specifications(&property.value)),
            Value::Array(array) => array
                .elements
                .iter()
                .try_for_each(|element| self.specifications(element)),
            _ => Ok(()),
        }
    }
}
