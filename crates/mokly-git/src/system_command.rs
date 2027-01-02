//! Git process environment sanitization and explicitly owned overrides.

use std::env;
use std::ffi::{OsStr, OsString};
use std::io;
use std::process::{Command, Stdio};

use mokly_platform::programs;

use crate::command::Request;

/// Build the Git command of `request` with a sanitized environment and the overrides.
///
/// Git comes from the first absolute entry of the `PATH` that the child gets:
/// the `PATH` of `environment` when it sets one, or else the inherited `PATH`.
/// A missing Git returns the error of a failed start.
pub(crate) fn git_command(
    request: &Request,
    environment: &[(&str, OsString)],
) -> io::Result<Command> {
    let inherited = env::var_os("PATH");
    let path = environment
        .iter()
        .rev()
        .find(|(name, _)| names_path(name))
        .map(|(_, value)| value.as_os_str())
        .or(inherited.as_deref())
        .unwrap_or_default();
    let mut command = Command::new(programs::find(OsStr::new("git"), path)?);
    command
        .args(&request.args)
        .current_dir(&request.directory)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    for variable in [
        "GIT_DIR",
        "GIT_WORK_TREE",
        "GIT_INDEX_FILE",
        "GIT_COMMON_DIR",
        "GIT_OBJECT_DIRECTORY",
        "GIT_ALTERNATE_OBJECT_DIRECTORIES",
        "GIT_NAMESPACE",
        "GIT_PREFIX",
        "GIT_SHALLOW_FILE",
        "GIT_GRAFT_FILE",
        "GIT_REPLACE_REF_BASE",
        "GIT_NO_REPLACE_OBJECTS",
        "GIT_IMPLICIT_WORK_TREE",
    ] {
        command.env_remove(variable);
    }
    command.env("GIT_NO_LAZY_FETCH", "1");
    command.env("GIT_OPTIONAL_LOCKS", "0");
    for (name, value) in environment {
        command.env(name, value);
    }
    Ok(command)
}

/// Whether an override called `name` sets the `PATH` of the child. Windows
/// variable names ignore case.
fn names_path(name: &str) -> bool {
    if cfg!(windows) {
        name.eq_ignore_ascii_case("PATH")
    } else {
        name == "PATH"
    }
}
