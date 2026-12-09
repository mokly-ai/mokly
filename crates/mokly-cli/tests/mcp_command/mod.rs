//! A `mokly mcp` process with piped standard streams, and local HTTP
//! listeners that answer one fixed status.

use std::io::{BufRead, BufReader, Lines, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::process::{Child, ChildStdin, ChildStdout, Command, ExitStatus, Stdio};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use serde_json::Value;

/// The `initialize` request of a client.
pub const INITIALIZE: &str = r#"{"jsonrpc":"2.0","id":0,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"command_tests","version":"1"}}}"#;

/// A `ping` request with the ID 9.
pub const PING: &str = r#"{"jsonrpc":"2.0","id":9,"method":"ping"}"#;

/// The hang guard of one exit: at least three times the two seconds that the
/// command gives a read of standard input that does not end.
const EXIT_WAIT: Duration = Duration::from_secs(10);

/// The answers that the command writes, one JSON-RPC message on each line.
pub type Answers = Lines<BufReader<ChildStdout>>;

/// Listen on a free port of 127.0.0.1, and answer each request with `status`
/// and no body, on a thread that runs until the test process ends. Give the
/// origin of the listener.
pub fn answering(status: u16) -> String {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let origin = format!("http://{}", listener.local_addr().unwrap());
    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            answer(&stream, status);
        }
    });
    origin
}

/// Read the head of one request, up to its empty line, and answer `status`.
fn answer(stream: &TcpStream, status: u16) {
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
    let head =
        format!("HTTP/1.1 {status} Status\r\ncontent-length: 0\r\nconnection: close\r\n\r\n");
    let mut writer = stream;
    let _ = writer.write_all(head.as_bytes());
}

/// Start `mokly mcp` with `environment` applied to its command, and give the
/// process with its input and its answers.
pub fn start(environment: impl FnOnce(&mut Command)) -> (Child, ChildStdin, Answers) {
    let mut command = Command::new(env!("CARGO_BIN_EXE_mokly"));
    command
        .arg("mcp")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    environment(&mut command);
    let mut child = command.spawn().unwrap();
    let input = child.stdin.take().unwrap();
    let answers = BufReader::new(child.stdout.take().unwrap()).lines();
    (child, input, answers)
}

/// Write one request, and read the answer that comes next.
pub fn request(input: &mut ChildStdin, answers: &mut Answers, line: &str) -> Value {
    writeln!(input, "{line}").unwrap();
    let answer = answers.next().unwrap().unwrap();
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
