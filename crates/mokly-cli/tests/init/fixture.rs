//! An isolated consumer checkout and an independent package fixture.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

use serde_json::Value;
use tempfile::TempDir;

pub(super) const SKILL: &str = "skills/mokly/SKILL.md";
pub(super) const SKILL_BYTES: &[u8] = b"Packaged skill bytes\r\n";
pub(super) const AGENT: &str = ".agents/skills/mokly/SKILL.md";
pub(super) const CLAUDE: &str = ".claude/skills/mokly/SKILL.md";
pub(super) const CONFIG: &str = "mokly.config.json";
pub(super) const MANIFEST: &str = "package.json";
pub(super) const HTML: &str = "specs/welcome.screen.html";
pub(super) const REACT: &str = "specs/welcome.mockup.tsx";

pub(super) struct Fixture {
    _temp: TempDir,
    pub(super) root: PathBuf,
    pub(super) package: PathBuf,
}

impl Fixture {
    pub(super) fn new() -> Self {
        let temp = TempDir::new().unwrap();
        let base = dunce::canonicalize(temp.path()).unwrap();
        let root = base.join("checkout");
        fs::create_dir(&root).unwrap();
        let package = base.join("installed");
        write(&package, SKILL, SKILL_BYTES);
        Self {
            _temp: temp,
            root,
            package,
        }
    }

    pub(super) fn git(&self) {
        let mut git = Command::new("git");
        self.isolate(&mut git, &self.root);
        let result = git.args(["init", "--quiet"]).output().unwrap();
        assert!(result.status.success(), "{}", stderr(&result));
    }

    pub(super) fn write(&self, file: &str, bytes: impl AsRef<[u8]>) {
        write(&self.root, file, bytes);
    }

    pub(super) fn read(&self, file: &str) -> Vec<u8> {
        fs::read(self.root.join(file)).unwrap()
    }

    pub(super) fn json(&self, file: &str) -> Value {
        serde_json::from_slice(&self.read(file)).unwrap()
    }

    pub(super) fn command(&self, cwd: &str, mode: &str) -> Command {
        let mut command = Command::new(env!("CARGO_BIN_EXE_mokly"));
        self.isolate(&mut command, &self.root.join(cwd));
        command
            .env("MOKLY_OUTPUT", mode)
            .env("MOKLY_PACKAGE_ROOT", &self.package)
            .env("MOKLY_SIDECARS", "this command needs no sidecars")
            .env("NO_COLOR", "1")
            .env("TERM", "xterm")
            .env_remove("MOKLY_DIAGNOSTIC")
            .env_remove("MOKLY_TOKEN")
            .env_remove("MOKLY_CONNECT_CODE");
        command
    }

    pub(super) fn init(&self, cwd: &str, mode: &str, args: &[&str]) -> Output {
        self.command(cwd, mode)
            .arg("init")
            .args(args)
            .output()
            .unwrap()
    }

    fn isolate(&self, command: &mut Command, cwd: &Path) {
        command
            .current_dir(cwd)
            .env("LC_ALL", "C")
            .env("GIT_CONFIG_NOSYSTEM", "1")
            .env("GIT_CONFIG_GLOBAL", self.package.join("gitconfig"))
            .env("GIT_CEILING_DIRECTORIES", self.root.parent().unwrap());
        for variable in ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"] {
            command.env_remove(variable);
        }
    }

    pub(super) fn absent(&self, file: &str) {
        let error = fs::symlink_metadata(self.root.join(file)).unwrap_err();
        assert_eq!(error.kind(), std::io::ErrorKind::NotFound, "{file}");
    }
}

fn write(root: &Path, file: &str, bytes: impl AsRef<[u8]>) {
    let path = root.join(file);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, bytes).unwrap();
}

pub(super) fn success(result: &Output) -> &str {
    assert_eq!(result.status.code(), Some(0), "{}", stderr(result));
    str::from_utf8(&result.stdout).unwrap()
}

pub(super) fn failure<'a>(result: &'a Output, code: &str, detail: &str) -> &'a str {
    assert_eq!(result.status.code(), Some(1), "{}", stderr(result));
    assert_eq!(result.stdout, b"");
    let message = stderr(result);
    assert!(
        message.starts_with(&format!("[mokly/{code}] ")),
        "{message}"
    );
    assert!(message.contains(detail), "{message} lacks {detail}");
    assert_eq!(message.lines().count(), 1, "{message}");
    message
}

pub(super) fn stderr(result: &Output) -> &str {
    str::from_utf8(&result.stderr).unwrap()
}
