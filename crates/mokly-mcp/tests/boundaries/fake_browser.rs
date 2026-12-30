//! A fake browser: a shell script that records each start, its sandbox, its
//! proxy switches, its process, its profile folder, its environment and a
//! child that it starts. Then it takes the ending of a start in the sandbox
//! or the ending of a start without it.

use std::collections::BTreeMap;
use std::env;
use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::PathBuf;
use std::sync::Arc;

use mokly_mcp::browser::{
    BrowserLookup, ChromiumCapture, Frame, Layout, PictureRequest, PictureSlot, PictureSlots,
    ServerProcess, SystemExecutables,
};
use mokly_model::axes::ColorScheme;
use mokly_platform::processes::{ProcessGroups, SystemProcessGroups};
use tempfile::TempDir;
use url::Url;

use super::endings::{Ending, shell};
use super::started::Started;

/// The variables that the shell of the fake browser sets itself.
const SHELL_VARIABLES: [&str; 3] = ["PWD", "SHLVL", "_"];

/// A fake browser in its own temporary folder.
pub(super) struct FakeBrowser {
    folder: TempDir,
}

impl FakeBrowser {
    /// Write the script with one ending for each start, as an executable file.
    pub(super) fn write(ending: Ending) -> Self {
        Self::each(ending, ending)
    }

    /// Write the script with the ending of a start in the sandbox and the
    /// ending of a start with `--no-sandbox`.
    pub(super) fn each(in_sandbox: Ending, without_sandbox: Ending) -> Self {
        let folder = tempfile::tempdir().unwrap();
        let path = |name: &str| folder.path().join(name).display().to_string();
        let script = format!(
            r#"#!/bin/sh
sandbox=sandbox
proxy=
for argument in "$@"; do
  case "$argument" in
    --user-data-dir=*) profile="${{argument#--user-data-dir=}}" ;;
    --no-sandbox) sandbox=no-sandbox ;;
    --proxy-*) proxy="$proxy $argument" ;;
  esac
done
printf '%s\n' "$sandbox$proxy" >> '{starts}'
env > '{environment}'
sleep 1000 </dev/null >/dev/null 2>&1 3>&- 4>&- &
printf '%s\n%s\n%s\n' "$$" "$profile" "$!" > '{facts}.part'
mv '{facts}.part' '{facts}'
if [ "$sandbox" = sandbox ]; then
{in_sandbox}else
{without_sandbox}fi
"#,
            starts = path("starts"),
            environment = path("environment"),
            facts = path("started"),
            in_sandbox = shell(in_sandbox),
            without_sandbox = shell(without_sandbox),
        );
        let browser = Self { folder };
        fs::write(browser.program(), script).unwrap();
        fs::set_permissions(browser.program(), fs::Permissions::from_mode(0o755)).unwrap();
        browser
    }

    /// The absolute path of the script, the value of `MOKLY_BROWSER`.
    pub(super) fn program(&self) -> PathBuf {
        self.folder.path().join("fake-browser")
    }

    /// The capture of the system with `MOKLY_BROWSER` set to this browser, for
    /// the server process `server`.
    pub(super) fn capture(&self, server: ServerProcess) -> ChromiumCapture {
        self.capture_in(server, Arc::new(SystemProcessGroups))
    }

    /// As [`Self::capture`], but `groups` owns the processes of each browser.
    pub(super) fn capture_in(
        &self,
        server: ServerProcess,
        groups: Arc<dyn ProcessGroups>,
    ) -> ChromiumCapture {
        let lookup = BrowserLookup::new(
            Some(self.program().into()),
            None,
            &[],
            Arc::new(SystemExecutables),
        );
        ChromiumCapture::new(lookup, groups, server)
    }

    /// For each start in order, `sandbox`, or `no-sandbox` when its arguments
    /// held `--no-sandbox`.
    pub(super) fn starts(&self) -> Vec<String> {
        self.recorded_starts()
            .into_iter()
            .map(|mut start| start.remove(0))
            .collect()
    }

    /// For each start in order, its arguments that start with `--proxy-`.
    pub(super) fn proxies(&self) -> Vec<Vec<String>> {
        self.recorded_starts()
            .into_iter()
            .map(|start| start[1..].to_vec())
            .collect()
    }

    /// Each recorded start: its sandbox word, then its proxy arguments.
    fn recorded_starts(&self) -> Vec<Vec<String>> {
        let starts = fs::read_to_string(self.folder.path().join("starts")).unwrap_or_default();
        starts
            .lines()
            .map(|start| start.split(' ').map(str::to_owned).collect())
            .collect()
    }

    /// The environment of the last start, without the variables that its
    /// shell sets itself.
    pub(super) fn environment(&self) -> BTreeMap<String, String> {
        let environment = fs::read_to_string(self.folder.path().join("environment")).unwrap();
        environment
            .lines()
            .filter_map(|line| line.split_once('='))
            .filter(|(name, _)| !SHELL_VARIABLES.contains(name))
            .map(|(name, value)| (name.to_owned(), value.to_owned()))
            .collect()
    }

    /// Wait until the last start has recorded its facts, and read them.
    pub(super) async fn started(&self) -> Started {
        Started::wait(&self.folder.path().join("started")).await
    }
}

/// The process of a server that does not run as root, with the environment
/// of the test.
pub(super) fn server() -> ServerProcess {
    ServerProcess {
        environment: env::vars_os().collect(),
        root: false,
        checkout: None,
    }
}

/// A picture of a document that the fake browser never loads.
pub(super) fn request() -> PictureRequest {
    PictureRequest {
        url: Url::parse("http://127.0.0.1:9/page/index.html").unwrap(),
        frame: Frame::Desktop,
        scheme: ColorScheme::Light,
        layout: Layout::Frame { full_page: false },
    }
}

/// A picture slot of its own.
pub(super) async fn slot() -> PictureSlot {
    PictureSlots::new(1).take().await
}
