//! A page can show a value that a module of `NODE_OPTIONS` sets. So the files of the repository among
//! these modules are an input of each render of their side.

use std::env;
use std::path::{Component, Path};

use mokly_model::material::digest;

use crate::node_options::{NodeOptions, is_absolute};
use crate::pool_options::Launch;
use crate::process_factory::NodeFactory;

impl NodeFactory {
    /// The digest of the repository files that Node loads for `NODE_OPTIONS` before a process in
    /// `launch.repository`, or `None` when each module comes from a package.
    pub(super) fn repository_preloads(&self, launch: &Launch) -> Option<String> {
        let installation = dunce::canonicalize(self.installation.as_deref()?).ok()?;
        let options = NodeOptions::parse(env::var("NODE_OPTIONS").ok()?)?;
        let preloads = [&options.preloads[..], &options.absolute].concat();
        if (preloads.iter()).all(|preload| installed(&installation, &preload.name)) {
            return None;
        }
        let base = dunce::canonicalize(&launch.repository).ok()?;
        let node = Self::node(launch).ok()?;
        let answers = self.preload_answers(&options, &preloads, &node, &launch.entry, &base)?;
        let digests: Vec<_> = answers.into_iter().map(|answer| answer.digest).collect();
        let authored = digests.iter().any(Option::is_some);
        authored.then(|| digest(format!("{digests:?}").as_bytes()))
    }
}

/// Whether a name certainly gives no file of the repository. Most projects name only tools, and
/// this answers without a Node process.
fn installed(installation: &Path, name: &str) -> bool {
    let outside = |path: &Path| {
        dunce::canonicalize(path).is_ok_and(|file| {
            let own = file.strip_prefix(installation);
            own.map_or(true, |own| {
                own.components()
                    .any(|part| part == Component::Normal("node_modules".as_ref()))
            })
        })
    };
    if is_absolute(name) {
        return outside(Path::new(name));
    }
    if name.starts_with('.') {
        return false;
    }
    let segments = if name.starts_with('@') { 2 } else { 1 };
    let package: Vec<_> = name.split('/').take(segments).collect();
    installation
        .ancestors()
        .map(|folder| folder.join("node_modules").join(package.join("/")))
        .find(|folder| folder.exists())
        .is_some_and(|folder| outside(&folder))
}

#[cfg(test)]
#[path = "_tests_/preload_digest_tests.rs"]
mod preload_digest_tests;
