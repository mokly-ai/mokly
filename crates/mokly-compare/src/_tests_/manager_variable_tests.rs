//! The variables of a manager command that depend on the manager and on the
//! private copy of the command.

use std::collections::BTreeMap;
use std::ffi::OsString;
use std::path::Path;

use super::manager_command_tests::request;
use crate::manager::Manager;
use crate::manager_command::variables;

#[test]
fn berry_install_disables_base_environment_files() {
    let mut command = request(Manager::YarnBerry, vec!["--immutable".into()]);
    command.size_root = Some("/ns/dependencies/entries/key".into());
    let captured = variables(&command).into_iter().collect::<BTreeMap<_, _>>();
    // The override points above the private entry, where a base cannot commit
    // a file, and the `?` marks it optional, so Berry injects no file.
    let mut expected = Path::new("/ns/dependencies/entries")
        .join(".mokly-no-environment-file")
        .into_os_string();
    expected.push("?");
    assert_eq!(captured["YARN_INJECT_ENVIRONMENT_FILES"], expected);
}

#[test]
fn scripts_mode_is_stored_on_the_command_instead_of_inferred_from_arguments() {
    let mut install = request(Manager::Npm, vec!["rebuild-base".into()]);
    install.scripts = true;
    let captured = variables(&install);
    assert!(
        !captured
            .iter()
            .any(|(name, _)| *name == "npm_config_ignore_scripts")
    );

    let probe = request(Manager::Npm, vec!["--version".into()]);
    let captured = variables(&probe);
    assert_eq!(
        captured
            .iter()
            .find(|(name, _)| *name == "npm_config_ignore_scripts")
            .map(|(_, value)| value),
        Some(&OsString::from("true"))
    );
}

#[test]
fn only_a_bun_install_in_a_private_copy_moves_the_bun_scratch_and_global_folders() {
    let mut probe = request(Manager::Bun, vec!["--version".into()]);
    probe.size_root = None;
    let captured = variables(&probe);
    for name in ["BUN_TMPDIR", "BUN_INSTALL_GLOBAL_DIR"] {
        assert!(!captured.iter().any(|(set, _)| *set == name), "{name}");
    }
}
