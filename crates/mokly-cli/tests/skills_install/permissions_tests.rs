//! File permissions of fresh and replacement skill files on Unix.

use std::fs::{self, Permissions};
use std::os::unix::fs::PermissionsExt;
use std::process::Command;

use super::{CLAUDE, INSTALLED_CLAUDE, checkout, installed_skill, success};

#[test]
fn fresh_skills_follow_the_umask_and_replacements_keep_the_mode() {
    let temp = checkout();
    let install = || {
        Command::new("/bin/sh")
            .args(["-c", "umask 022\nexec \"$@\"", "mokly"])
            .arg(env!("CARGO_BIN_EXE_mokly"))
            .args(["skills", "install", "--agent", "claude", "--skill", "mokly"])
            .current_dir(temp.path())
            .env_clear()
            .env("MOKLY_OUTPUT", "plain")
            .output()
            .unwrap()
    };
    let skill = temp.path().join(CLAUDE);
    let mode = || fs::metadata(&skill).unwrap().permissions().mode() & 0o777;

    success(install(), INSTALLED_CLAUDE);
    assert_eq!(mode(), 0o644, "fresh mode");
    fs::write(&skill, b"---\nname: mokly\n---\nPrevious skill.\n").unwrap();
    fs::set_permissions(&skill, Permissions::from_mode(0o664)).unwrap();

    success(install(), INSTALLED_CLAUDE);
    assert_eq!(mode(), 0o664, "replacement mode");
    installed_skill(&skill);
}
