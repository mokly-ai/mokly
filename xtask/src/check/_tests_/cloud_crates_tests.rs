//! The public cloud crates agree with the files that the public path list makes
//! public, as Git matches its globs.

use std::collections::BTreeSet;
use std::path::Path;
use std::sync::Arc;

use crate::command::SystemCommandRunner;
use crate::policy::environment::{Environment, SystemEnvironment};
use crate::policy::split::public_files;

use super::PUBLIC_CLOUD_CRATES;

#[test]
fn the_crate_list_names_every_public_mkc_crate_of_the_public_path_list() {
    let repository = SystemEnvironment {
        root: Path::new(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .unwrap()
            .to_path_buf(),
        commands: Arc::new(SystemCommandRunner),
    };
    assert_eq!(public_crates(&repository), PUBLIC_CLOUD_CRATES);
}

/// The sorted `mkc-` crate folders under `crates/` that hold at least one
/// public file.
fn public_crates(environment: &dyn Environment) -> Vec<String> {
    let folders: BTreeSet<String> = public_files(environment)
        .unwrap()
        .iter()
        .filter_map(|path| {
            let mut components = path.strip_prefix("crates").ok()?.components();
            let folder = components.next()?.as_os_str().to_str()?;
            components.next()?;
            folder.starts_with("mkc-").then(|| folder.to_owned())
        })
        .collect();
    folders.into_iter().collect()
}
