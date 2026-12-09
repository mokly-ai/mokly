//! A fake browser: a shell script that records each start, its process, its
//! profile folder and a child that it starts. It then fails, waits on its
//! pipe, aborts as Chromium does, or answers its first DevTools command, with
//! an ending for a start in the sandbox and one for a start without it.

use std::collections::BTreeMap;
use std::env;
use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::PathBuf;
use std::sync::Arc;

use mokly_mcp::browser::{
    BrowserLookup, ChromiumCapture, Frame, Layout, PictureRequest, ServerProcess, SystemExecutables,
};
use mokly_model::axes::ColorScheme;
use mokly_platform::processes::SystemProcessGroups;
use tempfile::TempDir;
use url::Url;

use super::started::Started;

/// The last line of the error output of a fake browser that fails.
pub(super) const LAST_LINE: &str =
    "[1209/070000.000000:ERROR:fake_browser.cc(1)] The fake browser stops.";

/// The last line of the error output of a fake browser that answers.
pub(super) const ANSWERED: &str =
    "[1209/070000.000000:ERROR:fake_browser.cc(2)] The fake browser stops after its first answer.";

/// The FATAL line of Chromium when its sandbox cannot start.
pub(super) const NO_SANDBOX: &str = "[1209/070000.000000:FATAL:zygote_host_impl_linux.cc(127)] No usable sandbox! If you want to live dangerously and need an immediate workaround, you can try using --no-sandbox.";

/// The FATAL line of a fake browser that also stops without the sandbox.
pub(super) const NO_LIBRARY: &str =
    "[1209/070000.000000:FATAL:fake_browser.cc(3)] The fake browser misses a library.";

/// The variables that the shell of the fake browser sets itself.
const SHELL_VARIABLES: [&str; 3] = ["PWD", "SHLVL", "_"];

/// What the fake browser does after it records its start.
#[derive(Clone, Copy)]
pub(super) enum Ending {
    /// Write two lines of error output, the line that ends a stack trace and
    /// an empty line, and exit 1.
    Fails,
    /// Read its DevTools pipe and never answer.
    Waits,
    /// Write the FATAL line and a stack trace of 3 KiB, as Chromium does, and
    /// exit 1.
    Aborts(&'static str),
    /// Answer its first DevTools command, write [`ANSWERED`], and exit 1.
    Answers,
}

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
for argument in "$@"; do
  case "$argument" in
    --user-data-dir=*) profile="${{argument#--user-data-dir=}}" ;;
    --no-sandbox) sandbox=no-sandbox ;;
  esac
done
echo "$sandbox" >> '{starts}'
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
        let lookup = BrowserLookup::new(
            Some(self.program().into()),
            None,
            &[],
            Arc::new(SystemExecutables),
        );
        ChromiumCapture::new(lookup, Arc::new(SystemProcessGroups), server)
    }

    /// For each start in order, `sandbox`, or `no-sandbox` when its arguments
    /// held `--no-sandbox`.
    pub(super) fn starts(&self) -> Vec<String> {
        let starts = fs::read_to_string(self.folder.path().join("starts")).unwrap_or_default();
        starts.lines().map(str::to_owned).collect()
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

/// The shell lines of an ending.
fn shell(ending: Ending) -> String {
    match ending {
        Ending::Fails => format!(
            "echo 'The fake browser starts.' >&2\necho '{LAST_LINE}' >&2\necho '[end of stack trace]' >&2\necho >&2\nexit 1\n"
        ),
        Ending::Waits => "exec cat <&3 >/dev/null\n".to_owned(),
        Ending::Aborts(fatal) => {
            format!(
                "cat >&2 <<'TRACE'\n{fatal}\n{}TRACE\nexit 1\n",
                stack_trace()
            )
        }
        Ending::Answers => format!(
            "dd bs=1 count=1 <&3 >/dev/null 2>&1\nprintf '{{\"id\":1,\"result\":{{}}}}\\000' >&4\necho '{ANSWERED}' >&2\nexit 1\n"
        ),
    }
}

/// A stack trace as Chromium writes it after a FATAL line: 64 frames, 3 KiB,
/// and the line that ends it.
fn stack_trace() -> String {
    let mut trace: String = (0..64u64)
        .map(|frame| {
            format!(
                "#{frame:02} 0x{:012x} (/opt/fake/chrome+0x{:07x})\n",
                0x5a00_0000_0000 + frame * 0x1000,
                frame * 0x40
            )
        })
        .collect();
    trace.push_str("[end of stack trace]\n");
    trace
}
