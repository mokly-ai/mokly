//! Prove the compiled program of a side without its physical folders.

use std::cmp::Reverse;
use std::collections::BTreeMap;
use std::path::Path;

use mokly_model::material::digest;
use mokly_sidecar::compiled::{CompiledGeneration, PhysicalInput};
use mokly_sidecar::methods::Bundle;
use serde::Serialize;

/// The compiled code of a side, the configuration files that its resolver read, and the
/// Mokly version, whose sidecar runs the code.
#[derive(Serialize)]
struct Program<'a> {
    version: &'a str,
    code: String,
    files: BTreeMap<String, String>,
}

/// The digest of the compiled code and of the captured resolver files in the side's roots.
///
/// It is none without complete evidence, because the program can then load a file that no
/// record names. A Vite compile never has complete evidence: its installed packages load
/// their own files when the program runs.
pub(crate) fn program_digest(
    version: &str,
    params: &Bundle,
    compiled: &CompiledGeneration,
) -> Option<String> {
    if !compiled.reuse_evidence.captured() {
        return None;
    }
    let folders = folders(params, compiled);
    let mut code = compiled
        .code
        .replace(&compiled.runtime_key, "mokly:runtime");
    for (folder, name) in &folders {
        let quoted = serde_json::to_string(folder).expect("a folder is a string");
        for text in [&quoted[1..quoted.len() - 1], folder] {
            code = code.replace(text, name);
        }
    }
    let files = compiled
        .reuse_evidence
        .inputs
        .iter()
        .filter_map(|(path, input)| {
            let PhysicalInput::File { digest } = input else {
                return None;
            };
            Some((logical(&folders, path)?, digest.clone()))
        })
        .collect();
    let encoded = serde_json::to_vec(&Program {
        version,
        code,
        files,
    })
    .expect("a program contains only strings and string-keyed maps");
    Some(digest(&encoded))
}

/// Each physical folder of the side with its name in equal checkouts, longest path first.
fn folders<'a>(params: &'a Bundle, compiled: &'a CompiledGeneration) -> Vec<(&'a str, String)> {
    let dependencies = compiled.dependency_roots.iter().enumerate();
    let repositories = params.repository_roots.iter().enumerate();
    let mut folders = vec![(params.source_root.as_str(), "mokly:source".to_owned())];
    folders.extend(
        dependencies.map(|(index, root)| (root.as_str(), format!("mokly:dependencies:{index}"))),
    );
    folders.extend(
        repositories.map(|(index, root)| (root.as_str(), format!("mokly:repository:{index}"))),
    );
    folders.sort_by_key(|(folder, _)| Reverse(folder.len()));
    folders
}

/// The name of a file below one of the folders. The code already shows the effect of a
/// configuration file above the checkout.
fn logical(folders: &[(&str, String)], path: &str) -> Option<String> {
    folders.iter().find_map(|(folder, name)| {
        let relative = Path::new(path).strip_prefix(folder).ok()?;
        Some(format!("{name}/{}", relative.to_string_lossy()))
    })
}
