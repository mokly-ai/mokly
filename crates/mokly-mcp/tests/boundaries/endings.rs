//! The endings of a fake browser: what its script does after it records
//! its start, and the texts that each ending writes.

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

/// The PNG of a picture of a fake browser, in base64.
pub(super) const PNG: &str = "UE5H";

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
    /// Answer each DevTools command of a picture, and wait on its pipe.
    Pictures,
}

/// The shell lines of an ending.
pub(super) fn shell(ending: Ending) -> String {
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
        Ending::Pictures => format!("printf '{}' >&4\nexec cat <&3 >/dev/null\n", answers()),
    }
}

/// The messages of a browser that answers each command of a picture, as one
/// format of `printf` with each NUL as `\000`. Each command ID from 1 to 32
/// gets one answer that holds each field that a step of a picture reads, and
/// the load event of the page follows each answer. The value of a script is
/// 200, the HTTP status of the document after its fonts. So the answers fit
/// the steps of a picture in the frame in any order.
fn answers() -> String {
    (1..=32)
        .map(|id| {
            format!(
                r#"{{"id":{id},"result":{{"targetId":"T","sessionId":"S","frameId":"F","result":{{"type":"number","value":200}},"data":"{PNG}"}}}}\000{{"method":"Page.loadEventFired","sessionId":"S","params":{{}}}}\000"#
            )
        })
        .collect()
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
