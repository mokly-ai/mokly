//! Locked install roots selected from configuration and package ancestors.

use crate::ancestor_roots;
use crate::error::{Error, Result};
use crate::inputs::Inputs;
use crate::local_packages;
use crate::manager::{Manager, RepositoryPath, Root, version_major};
use crate::manager_bun;
use crate::manager_classic::{self, Configuration};
use crate::manager_yaml;
use crate::manager_yarnrc;

pub(crate) fn roots(inputs: &Inputs, configured: &[String]) -> Result<Vec<Root>> {
    let manifests = local_packages::manifests(&inputs.files)?;
    let mut roots = Vec::new();
    for directory in directories(configured) {
        if ![
            "npm-shrinkwrap.json",
            "package-lock.json",
            "pnpm-lock.yaml",
            "yarn.lock",
            "bun.lock",
            "bun.lockb",
        ]
        .iter()
        .any(|name| file(inputs, &directory, name).is_some())
        {
            continue;
        }
        if !manifests.contains_key(&directory) {
            return Err(Error::UnsupportedManager);
        }
        let pin = manifests
            .get(&directory)
            .and_then(|manifest| manifest.package_manager.as_deref());
        let mut manager = if file(inputs, &directory, "npm-shrinkwrap.json").is_some()
            || file(inputs, &directory, "package-lock.json").is_some()
        {
            Manager::Npm
        } else if file(inputs, &directory, "pnpm-lock.yaml").is_some() {
            Manager::Pnpm
        } else if file(inputs, &directory, "yarn.lock").is_some() {
            yarn(inputs, &directory)?
        } else {
            Manager::Bun
        };
        let mut requested = None;
        if let Some(pin) = pin {
            let Some((name, version)) = pin.split_once('@') else {
                return Err(Error::UnsupportedVersion);
            };
            let version = version.split('+').next().unwrap_or("");
            manager = match name {
                "npm" => Manager::Npm,
                "pnpm" => Manager::Pnpm,
                "yarn" => match version_major(version) {
                    Some(1) => Manager::YarnClassic,
                    Some(4) => Manager::YarnBerry,
                    _ => return Err(Error::UnsupportedVersion),
                },
                "bun" => Manager::Bun,
                _ => return Err(Error::UnsupportedManager),
            };
            if manager.pinned() {
                if !manager.supports(version) {
                    return Err(Error::UnsupportedVersion);
                }
                requested = Some(version.to_owned());
            }
        }
        let lock = match manager {
            Manager::Npm => file(inputs, &directory, "npm-shrinkwrap.json")
                .or_else(|| file(inputs, &directory, "package-lock.json")),
            Manager::Pnpm => file(inputs, &directory, "pnpm-lock.yaml"),
            Manager::YarnClassic | Manager::YarnBerry => {
                if yarn(inputs, &directory)? != manager {
                    return Err(Error::UnsupportedVersion);
                }
                file(inputs, &directory, "yarn.lock")
            }
            Manager::Bun => file(inputs, &directory, "bun.lock"),
        };
        if lock.is_none() {
            return Err(Error::UnsupportedManager);
        }
        if manager == Manager::Bun
            && let Some(config) = file(inputs, &directory, "bunfig.toml")
        {
            manager_bun::validate(config, &path(&directory, "bunfig.toml"))?;
        }
        let berry_cache = if manager == Manager::YarnBerry {
            berry_config(inputs, &directory)?.1
        } else {
            None
        };
        roots.push(Root {
            classic: if manager == Manager::YarnClassic {
                Some(Configuration::read(inputs, &directory)?)
            } else {
                None
            },
            berry_cache,
            directory,
            manager,
            requested,
            version: String::new(),
        });
    }
    if roots.is_empty() {
        return Err(Error::UnsupportedManager);
    }
    Ok(roots)
}

pub(crate) fn directories(configured: &[String]) -> Vec<String> {
    let mut candidates = vec![String::new()];
    for configured in configured {
        for directory in ancestor_roots::directories(configured) {
            if !candidates.contains(&directory) {
                candidates.push(directory);
            }
        }
    }
    candidates
}

fn yarn(inputs: &Inputs, root: &str) -> Result<Manager> {
    let Some(lock) = file(inputs, root, "yarn.lock") else {
        return Err(Error::UnsupportedManager);
    };
    if manager_classic::lockfile(lock) {
        return Ok(Manager::YarnClassic);
    }
    if !manager_yaml::fields(lock, &path(root, "yarn.lock"))?.contains_key("__metadata") {
        return Err(Error::UnsupportedManager);
    }
    match berry_linker(inputs, root)?.as_deref() {
        Some("node-modules") => {}
        None | Some("pnp") => return Err(Error::YarnPnp),
        _ => return Err(Error::UnsupportedManager),
    }
    Ok(Manager::YarnBerry)
}

fn berry_linker(inputs: &Inputs, root: &str) -> Result<Option<String>> {
    Ok(berry_config(inputs, root)?.0)
}

fn berry_config(inputs: &Inputs, root: &str) -> Result<(Option<String>, Option<RepositoryPath>)> {
    let mut linker = None;
    let mut cache = None;
    for directory in ancestor_roots::directories(root) {
        let Some(bytes) = file(inputs, &directory, ".yarnrc.yml") else {
            continue;
        };
        let path = path(&directory, ".yarnrc.yml");
        let config = manager_yaml::fields(bytes, &path)?;
        if config.contains_key("plugins")
            || config.contains_key("networkSettings")
            || config
                .get("defaultProtocol")
                .is_some_and(|value| value.as_deref() != Some("npm:"))
        {
            return Err(Error::InvalidInput { path });
        }
        manager_yarnrc::validate(bytes, &path, &directory, root)?;
        if linker.is_none()
            && let Some(value) = config.get("nodeLinker")
        {
            linker = Some(
                value
                    .clone()
                    .ok_or(Error::InvalidInput { path: path.clone() })?,
            );
        }
        if cache.is_none()
            && let Some(value) = config.get("cacheFolder")
        {
            cache = Some(RepositoryPath::confine(
                &directory,
                value.as_deref().ok_or(Error::InvalidInput { path })?,
            )?);
        }
    }
    Ok((linker, cache))
}

fn file<'a>(inputs: &'a Inputs, root: &str, name: &str) -> Option<&'a [u8]> {
    let path = path(root, name);
    inputs
        .files
        .iter()
        .find(|(candidate, _)| candidate.as_str() == path)
        .map(|(_, bytes)| bytes.as_slice())
}

fn path(root: &str, name: &str) -> String {
    if root.is_empty() {
        name.to_owned()
    } else {
        format!("{root}/{name}")
    }
}

#[cfg(test)]
#[path = "_tests_/manager_plan_tests.rs"]
mod manager_plan_tests;

#[cfg(test)]
#[path = "_tests_/bun_plan_tests.rs"]
mod bun_plan_tests;
