//! Isolated checkout, stored OAuth credential and native command.

use std::fs::{self, File, OpenOptions};
use std::path::{Path, PathBuf};
use std::process::Output;

use rustix::fs::{CWD, FileType, Mode, mknodat};
use serde_json::{Value, json};
use tempfile::TempDir;
use tokio::process::Command;

const CATALOGUE: &str = "tools/mokly.config.json";
const SCREEN: &str = "tools/specs/home.screen.html";

pub(super) struct Fixture {
    directory: TempDir,
    root: PathBuf,
    config: PathBuf,
    temporary: PathBuf,
}

impl Fixture {
    pub(super) fn new() -> Self {
        let directory = tempfile::tempdir().unwrap();
        let root = directory.path().join("checkout");
        let config = directory.path().join("config");
        let temporary = directory
            .path()
            .join("old-access-old-refresh-other-secret-new-access-new-refresh");
        fs::create_dir_all(root.join("tools/specs")).unwrap();
        fs::create_dir_all(config.join("mokly")).unwrap();
        fs::create_dir(&temporary).unwrap();
        fs::write(root.join(CATALOGUE), "{}").unwrap();
        fs::write(root.join(SCREEN), "---\ntitle: Home\n---\n<p>Home</p>\n").unwrap();
        git(&root, &["init", "-q"]);
        git(
            &root,
            &[
                "remote",
                "add",
                "origin",
                "git@git.example.com:Group/Design.git",
            ],
        );
        commit(&root);
        Self {
            directory,
            root,
            config,
            temporary,
        }
    }

    pub(super) fn root(&self) -> &Path {
        &self.root
    }

    pub(super) fn store_login(&self, origin: &str) {
        let credentials = json!({
            origin: {"access_token":"old-access", "refresh_token":"old-refresh", "scope":"publish"},
            "https://stored.example": {"access_token":"Other-Host", "refresh_token":"other-secret", "scope":"publish"}
        });
        fs::write(self.credentials(), credentials.to_string()).unwrap();
    }

    pub(super) fn saved_refresh(&self, origin: &str) -> String {
        let credentials: Value =
            serde_json::from_slice(&fs::read(self.credentials()).unwrap()).unwrap();
        credentials[origin]["refresh_token"]
            .as_str()
            .unwrap()
            .to_owned()
    }

    pub(super) fn check_child_environment(&self) -> PathBuf {
        fs::write(self.root.join(CATALOGUE), r#"{"postcss":"postcss.mjs","stylesheets":[{"match":"**","stylesheets":["style.css"]}]}"#).unwrap();
        fs::write(self.root.join("tools/style.css"), "p { color: red; }").unwrap();
        fs::write(
            self.root.join("tools/postcss.mjs"),
            r#"
import { writeFileSync } from 'node:fs';

export default { plugins: [{
  postcssPlugin: 'check-credentials',
  Once() {
    const checked = Object.entries(process.env).filter(([name]) => name !== 'TMPDIR');
    const values = [...checked.map(([, value]) => value), ...process.argv];
    const secrets = ['old-access', 'old-refresh', 'new-access', 'new-refresh', 'other-secret'];
    const leaked = values.some(value => secrets.some(secret => value.includes(secret)));
    writeFileSync(process.env.PUBLISH_CHILD_EVIDENCE, leaked ? 'leaked' : 'clean');
  },
}] };
"#,
        )
        .unwrap();
        commit(&self.root);
        self.directory.path().join("child-environment")
    }

    fn credentials(&self) -> PathBuf {
        self.config.join("mokly/credentials.json")
    }

    /// Hold each read of the login store until the writer closes this FIFO.
    pub(super) fn block_store(&self) -> PathBuf {
        let path = self.credentials();
        mknodat(CWD, &path, FileType::Fifo, Mode::RUSR | Mode::WUSR, 0).unwrap();
        path
    }

    pub(super) fn store_lock_path(&self) -> PathBuf {
        self.credentials().with_file_name("credentials.lock")
    }

    pub(super) fn lock_store(&self) -> File {
        let file = OpenOptions::new()
            .read(true)
            .write(true)
            .create_new(true)
            .open(self.store_lock_path())
            .unwrap();
        file.lock().unwrap();
        file
    }

    pub(super) fn commit_config(&self, path: &str, text: &str) {
        fs::write(self.root.join(path), text).unwrap();
        commit(&self.root);
    }

    pub(super) fn branch(&self, name: &str) {
        git(&self.root, &["branch", name]);
    }

    pub(super) fn command(&self) -> Command {
        self.command_with(&["--no-changes"])
    }

    pub(super) fn command_with(&self, arguments: &[&str]) -> Command {
        let binary = std::env::var_os("MOKLY_TEST_PUBLISH_BINARY")
            .unwrap_or_else(|| env!("CARGO_BIN_EXE_mokly").into());
        let mut command = Command::new(binary);
        command
            .current_dir(self.root.join("tools/specs"))
            .arg("publish")
            .args(arguments)
            .env("MOKLY_OUTPUT", "plain")
            .env(
                "MOKLY_VIEWER_DIST",
                concat!(env!("CARGO_MANIFEST_DIR"), "/../../packages/viewer/dist"),
            )
            .env("XDG_CONFIG_HOME", &self.config)
            .env("XDG_CACHE_HOME", self.directory.path().join("cache"))
            .env("TMPDIR", &self.temporary)
            .env("NO_PROXY", "127.0.0.1,localhost")
            .kill_on_drop(true);
        for name in [
            "CI",
            "MOKLY_TOKEN",
            "MOKLY_ENDPOINT",
            "MOKLY_DIAGNOSTIC",
            "MOKLY_PROGRESS",
            "GITHUB_ACTIONS",
            "ALL_PROXY",
            "HTTP_PROXY",
            "HTTPS_PROXY",
            "all_proxy",
            "http_proxy",
            "https_proxy",
            "no_proxy",
            "REQUEST_METHOD",
        ] {
            command.env_remove(name);
        }
        command
    }

    pub(super) fn publish(&self, endpoint: &str) -> Command {
        let mut command = self.command();
        command.env("MOKLY_ENDPOINT", endpoint);
        command
    }
}

fn git(root: &Path, arguments: &[&str]) {
    let output = std::process::Command::new("git")
        .current_dir(root)
        .args([
            "-c",
            "user.name=Mokly Test",
            "-c",
            "user.email=mokly@example.test",
            "-c",
            "commit.gpgsign=false",
        ])
        .args(arguments)
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
}

fn commit(root: &Path) {
    git(root, &["add", "."]);
    git(root, &["commit", "-qm", "fixture"]);
}

pub(super) fn assert_failure(output: &Output, code: &str) {
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert_eq!(output.status.code(), Some(1), "{stderr}");
    assert!(stderr.starts_with(&format!("[mokly/{code}] ")), "{stderr}");
}
