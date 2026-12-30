//! The configured package roots of a JSON configuration file, as repository
//! paths.

use serde::Deserialize;
use serde_json::Value;

/// The fields of a configuration that select package roots.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Configuration {
    module_resolution: Option<ModuleResolution>,
}

/// The module resolution fields that select package roots.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ModuleResolution {
    package_roots: Option<Vec<String>>,
}

/// The repository-relative folder of a repository-relative configuration
/// file. The repository root is empty.
pub fn configuration_directory(configuration_path: &str) -> &str {
    configuration_path
        .rsplit_once('/')
        .map_or("", |(parent, _)| parent)
}

/// The `moduleResolution.packageRoots` of the configuration bytes as
/// repository paths, in authored order. Each value joins the configuration
/// directory lexically, without `.`, `..`, or empty segments. Bytes that are
/// not a JSON configuration select no root, and so does an absolute value or
/// a value that leaves the repository, because Mokly rejects such a
/// configuration when it loads it. A repeated key keeps its last value, as
/// when Mokly loads the configuration.
pub fn configured_package_roots(configuration_path: &str, bytes: &[u8]) -> Vec<String> {
    let Ok(configuration) =
        serde_json::from_slice::<Value>(bytes).and_then(serde_json::from_value::<Configuration>)
    else {
        return Vec::new();
    };
    let directory = configuration_directory(configuration_path);
    configuration
        .module_resolution
        .and_then(|resolution| resolution.package_roots)
        .unwrap_or_default()
        .iter()
        .filter_map(|value| repository_path(directory, value))
        .collect()
}

fn repository_path(directory: &str, value: &str) -> Option<String> {
    if value.starts_with('/') {
        return None;
    }
    let mut segments: Vec<&str> = Vec::new();
    for segment in directory.split('/').chain(value.split('/')) {
        match segment {
            "" | "." => {}
            ".." => {
                segments.pop()?;
            }
            segment => segments.push(segment),
        }
    }
    Some(segments.join("/"))
}

#[cfg(test)]
#[path = "_tests_/configuration_tests.rs"]
mod configuration_tests;
