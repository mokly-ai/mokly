//! A `mokly mcp` process with piped standard streams, local HTTP listeners
//! that answer one fixed status or one body, and a fake browser that cannot
//! start in the sandbox of Chromium.

mod answers;
mod browser_folder_tests;
mod panic_tests;
mod process;

use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::os::unix::fs::PermissionsExt;
use std::path::PathBuf;
use std::process::{Child, ChildStdin, Command, ExitStatus, Stdio};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use serde_json::Value;
use tempfile::TempDir;

pub use answers::Answers;
pub use process::{INITIALIZE, command};

/// A `ping` request with the ID 9.
pub const PING: &str = r#"{"jsonrpc":"2.0","id":9,"method":"ping"}"#;

/// A small catalogue index that serve can give: the fixture of the tool tests
/// of `mokly-mcp`, which check it with the strict index reader of the model.
pub const INDEX: &str = include_str!("../../../mokly-mcp/src/tools/_tests_/fixtures/index.json");

/// The FATAL line of Chromium when its sandbox cannot start.
pub const NO_SANDBOX: &str =
    "[1209/070000.000000:FATAL:zygote_host_impl_linux.cc(127)] No usable sandbox!";

/// The hang guard of one exit: at least three times the two seconds that the
/// command gives a read of standard input that does not end.
const EXIT_WAIT: Duration = Duration::from_secs(10);

/// Listen on a free port of 127.0.0.1, and answer each request with `status`
/// and no body, on a thread that runs until the test process ends. Give the
/// origin of the listener.
pub fn answering(status: u16) -> String {
    listen(status, "")
}

/// Listen on a free port of 127.0.0.1, and answer each request with 200 and
/// `body`, on a thread that runs until the test process ends. Give the origin
/// of the listener.
pub fn serving(body: &'static str) -> String {
    listen(200, body)
}

fn listen(status: u16, body: &'static str) -> String {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let origin = format!("http://{}", listener.local_addr().unwrap());
    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            answer(&stream, status, body);
        }
    });
    origin
}

/// Read the head of one request, up to its empty line, and answer `status`
/// with `body`.
fn answer(stream: &TcpStream, status: u16, body: &str) {
    let mut reader = BufReader::new(stream);
    let mut line = String::new();
    loop {
        line.clear();
        match reader.read_line(&mut line) {
            Ok(0) | Err(_) => return,
            Ok(_) if line == "\r\n" => break,
            Ok(_) => {}
        }
    }
    let head = format!(
        "HTTP/1.1 {status} Status\r\ncontent-length: {}\r\nconnection: close\r\n\r\n",
        body.len()
    );
    let mut writer = stream;
    let _ = writer.write_all(head.as_bytes());
    let _ = writer.write_all(body.as_bytes());
}

/// Start `mokly mcp` with a piped standard input and with `environment`
/// applied to its command, and give the process with its input and its
/// answers.
pub fn start(environment: impl FnOnce(&mut Command)) -> (Child, ChildStdin, Answers) {
    let mut command = command();
    command.stdin(Stdio::piped());
    environment(&mut command);
    let mut child = command.spawn().unwrap();
    let input = child.stdin.take().unwrap();
    let answers = Answers::of(&mut child);
    (child, input, answers)
}

/// Write one request, and read the answer that comes next. A process that
/// ends before it answers fails the test with its exit status and its error
/// output.
pub fn request(input: &mut ChildStdin, answers: &mut Answers, line: &str) -> Value {
    let answer = match writeln!(input, "{line}") {
        Ok(()) => answers.next(),
        Err(_) => None,
    };
    let Some(answer) = answer else {
        panic!("{}", answers.ended(line, EXIT_WAIT));
    };
    serde_json::from_str(&answer).unwrap()
}

/// Wait for the exit of the process, and give its status and its error
/// output. A process that has not exited after the hang guard is killed, and
/// the test fails.
pub fn exit(mut child: Child) -> (ExitStatus, String) {
    let pid = child.id();
    let mut stderr = child.stderr.take().unwrap();
    let (sender, receiver) = mpsc::channel();
    thread::spawn(move || {
        let _ = sender.send(child.wait());
    });
    let Ok(status) = receiver.recv_timeout(EXIT_WAIT) else {
        // SAFETY: the PID belongs to this test's live child; SIGKILL ends it.
        unsafe { libc::kill(pid as i32, libc::SIGKILL) };
        panic!("mokly mcp did not exit in {EXIT_WAIT:?}");
    };
    let mut text = String::new();
    stderr.read_to_string(&mut text).unwrap();
    (status.unwrap(), text)
}

/// A fake browser in its own temporary folder. At each start, it records its
/// profile folder and its temporary folder. Without `--no-sandbox`, it then
/// writes [`NO_SANDBOX`] and exits 1. With it, it answers its first DevTools
/// command and exits 1 with no error output.
pub struct FakeBrowser {
    folder: TempDir,
}

impl FakeBrowser {
    /// Write the script as an executable file.
    pub fn write() -> Self {
        let browser = Self {
            folder: tempfile::tempdir().unwrap(),
        };
        let script = format!(
            r#"#!/bin/sh
for argument in "$@"; do
  case "$argument" in
    --user-data-dir=*) echo "${{argument#--user-data-dir=}}" >> "$0.profiles" ;;
  esac
done
echo "${{TMPDIR-}}" >> "$0.temporary"
echo "${{MAC_CHROMIUM_TMPDIR-}}" >> "$0.mac"
for argument in "$@"; do
  if [ "$argument" = --no-sandbox ]; then
    dd bs=1 count=1 <&3 >/dev/null 2>&1
    printf '{{"id":1,"result":{{}}}}\000' >&4
    exit 1
  fi
done
echo '{NO_SANDBOX}' >&2
exit 1
"#
        );
        fs::write(browser.program(), script).unwrap();
        fs::set_permissions(browser.program(), fs::Permissions::from_mode(0o755)).unwrap();
        browser
    }

    /// The profile folder, the `TMPDIR` and the `MAC_CHROMIUM_TMPDIR` of each
    /// start, in order.
    pub fn folders(&self) -> Vec<[PathBuf; 3]> {
        let lines = |extension: &str| {
            let text = fs::read_to_string(self.program().with_extension(extension)).unwrap();
            text.lines().map(PathBuf::from).collect::<Vec<_>>()
        };
        lines("profiles")
            .into_iter()
            .zip(lines("temporary"))
            .zip(lines("mac"))
            .map(|((profile, temporary), mac)| [profile, temporary, mac])
            .collect()
    }

    /// The absolute path of the script, the value of `MOKLY_BROWSER`.
    pub fn program(&self) -> PathBuf {
        self.folder.path().join("fake-browser")
    }
}
