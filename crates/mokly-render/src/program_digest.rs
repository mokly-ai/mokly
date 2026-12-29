//! Prove the compiled program of a side without its physical folders.

use std::cmp::Reverse;
use std::collections::BTreeMap;
use std::path::Path;

use mokly_model::material::digest;
use mokly_sidecar::compiled::{CompiledGeneration, PhysicalInput};
use mokly_sidecar::methods::Bundle;
use serde::Serialize;

/// Names that can give a program its physical folder. The sidecar supplies the first two.
const FOLDER_READS: [&str; 4] = ["__dirname", "__filename", "cwd", "require.resolve"];

/// The compiled code of a side, the files that its resolver read, the lookups of its
/// manifests, and the Mokly and Node programs that run the code.
#[derive(Serialize)]
struct Program<'a> {
    toolchain: &'a str,
    code: String,
    files: BTreeMap<String, String>,
    manifests: BTreeMap<String, &'a str>,
    metadata: &'a BTreeMap<String, Option<String>>,
}

/// The digest of the compiled code, the captured resolver files, and the toolchain.
///
/// It is none without complete evidence, because the program can then load a file that no
/// record names. A Vite compile never has complete evidence: its installed packages load
/// their own files when the program runs. It is also none for a program that can read its
/// physical folder, because two folders can then give two renders.
pub(crate) fn program_digest(params: &Bundle, compiled: &CompiledGeneration) -> Option<String> {
    let content = compiled.content_inputs.as_ref()?;
    let reads_folder = || FOLDER_READS.iter().any(|name| compiled.code.contains(name));
    if !compiled.reuse_evidence.captured() || reads_folder() {
        return None;
    }
    let folders = folders(params, compiled);
    let mut code = compiled.code.replace(&compiled.runtime_key, "\0runtime");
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
            Some((logical(&folders, path), digest.clone()))
        })
        .collect();
    // An absent lookup above the checkout names the folder. A file that appears adds a record.
    let manifests = content
        .manifests
        .iter()
        .filter_map(|(path, digest)| Some((logical(&folders, path), digest.as_deref()?)))
        .collect();
    let encoded = serde_json::to_vec(&Program {
        toolchain: &content.toolchain,
        code,
        files,
        manifests,
        metadata: &compiled.metadata_inputs,
    })
    .expect("a program contains only strings and string-keyed maps");
    Some(digest(&encoded))
}

/// Each physical folder of the side with its name in equal checkouts, longest path first.
/// A name starts with a null character, which compiled code writes only as an escape.
fn folders<'a>(params: &'a Bundle, compiled: &'a CompiledGeneration) -> Vec<(&'a str, String)> {
    let dependencies = compiled.dependency_roots.iter().enumerate();
    let repositories = params.repository_roots.iter().enumerate();
    let mut folders = vec![(params.source_root.as_str(), "\0source".to_owned())];
    folders.extend(
        dependencies.map(|(index, root)| (root.as_str(), format!("\0dependencies:{index}"))),
    );
    folders
        .extend(repositories.map(|(index, root)| (root.as_str(), format!("\0repository:{index}"))));
    folders.sort_by_key(|(folder, _)| Reverse(folder.len()));
    folders
}

/// The name of a file below one of the folders. Another file keeps its absolute path.
fn logical(folders: &[(&str, String)], path: &str) -> String {
    let named = folders.iter().find_map(|(folder, name)| {
        let relative = Path::new(path).strip_prefix(folder).ok()?;
        Some(format!("{name}/{}", relative.to_string_lossy()))
    });
    named.unwrap_or_else(|| path.to_owned())
}

#[cfg(test)]
#[path = "_tests_/program_digest_tests.rs"]
mod program_digest_tests;
