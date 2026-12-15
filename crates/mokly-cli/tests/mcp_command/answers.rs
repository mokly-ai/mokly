//! The answers of a `mokly mcp` process, and the failure of a request that the
//! process did not answer: its exit status and its error output.

use std::fs::File;
use std::io::{BufRead, BufReader, Lines, Read};
use std::os::fd::AsFd;
use std::os::unix::process::ExitStatusExt;
use std::process::{Child, ChildStdout, ExitStatus};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use rustix::process::{Pid, Signal, WaitOptions, kill_process, waitpid};

/// The answers that the command writes, one JSON-RPC message on each line,
/// and what tells why an answer is missing.
pub struct Answers {
    lines: Lines<BufReader<ChildStdout>>,
    process: Pid,
    /// A second handle of the error output. Only a request that got no answer
    /// reads it, so the exit of a test still reads the whole output.
    errors: File,
}

impl Answers {
    /// Take the standard output of `child`, and keep a second handle of its
    /// error output.
    pub(super) fn of(child: &mut Child) -> Self {
        let errors = child.stderr.as_ref().unwrap().as_fd();
        Self {
            errors: File::from(errors.try_clone_to_owned().unwrap()),
            lines: BufReader::new(child.stdout.take().unwrap()).lines(),
            process: Pid::from_child(child),
        }
    }

    /// The next answer, or `None` when standard output ended.
    pub(super) fn next(&mut self) -> Option<String> {
        self.lines.next().map(|answer| answer.unwrap())
    }

    /// The failure of the request `line`, which the process did not answer:
    /// its exit status, or its kill when it has not exited after `wait`, and
    /// its error output.
    pub(super) fn ended(&mut self, line: &str, wait: Duration) -> String {
        let process = self.process;
        let (sender, receiver) = mpsc::channel();
        thread::spawn(move || {
            let _ = sender.send(waitpid(Some(process), WaitOptions::empty()));
        });
        let status = match receiver.recv_timeout(wait) {
            Ok(Ok(Some((_, status)))) => ExitStatus::from_raw(status.as_raw()).to_string(),
            Ok(other) => format!("no exit status ({other:?})"),
            Err(_) => {
                let _ = kill_process(process, Signal::KILL);
                format!("no exit in {wait:?}, so the test killed it")
            }
        };
        let mut output = String::new();
        let _ = self.errors.read_to_string(&mut output);
        format!("mokly mcp gave no answer to {line}: {status}. Its error output:\n{output}")
    }
}
