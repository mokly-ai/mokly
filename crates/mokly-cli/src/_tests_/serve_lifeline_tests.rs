//! The lifeline choice for each host value and kind of standard input, and its warning lines.

use std::ffi::OsStr;

use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::Redactor;
#[cfg(unix)]
use rustix::fs::FileType;

use super::{Input, Lifeline, Warning, choose};

#[test]
fn chooses_the_lifeline_from_the_value_and_the_input() {
    for (value, input, expected) in [
        (None, Input::Pipe, Ok(Lifeline::Off)),
        (Some(""), Input::Pipe, Ok(Lifeline::Off)),
        (Some("stdin"), Input::Pipe, Ok(Lifeline::Stdin)),
        (Some("stdin"), Input::Other, Err(Warning::NoPipe)),
        (Some("STDIN"), Input::Pipe, Err(Warning::UnknownValue)),
        (Some("pipe"), Input::Other, Err(Warning::UnknownValue)),
        (None, Input::Unsupported, Ok(Lifeline::Off)),
        (Some(""), Input::Unsupported, Ok(Lifeline::Off)),
        (Some("stdin"), Input::Unsupported, Err(Warning::Unsupported)),
        (Some("pipe"), Input::Unsupported, Err(Warning::Unsupported)),
    ] {
        assert_eq!(
            choose(value.map(OsStr::new), input),
            expected,
            "MOKLY_LIFELINE {value:?} with {input:?} standard input"
        );
    }
}

#[cfg(unix)]
#[test]
fn only_a_pipe_or_a_socket_on_standard_input_carries_the_lifeline() {
    for (kind, expected) in [
        (FileType::Fifo, Ok(Lifeline::Stdin)),
        (FileType::Socket, Ok(Lifeline::Stdin)),
        (FileType::CharacterDevice, Err(Warning::NoPipe)),
        (FileType::RegularFile, Err(Warning::NoPipe)),
    ] {
        assert_eq!(
            choose(Some(OsStr::new("stdin")), Input::from(kind)),
            expected,
            "{kind:?} standard input"
        );
    }
}

#[test]
fn each_warning_uses_the_serve_warning_form() {
    let style = |mode| Style {
        mode,
        color: false,
        ascii: false,
        columns: 120,
    };
    for (warning, mode, expected) in [
        (
            Warning::UnknownValue,
            Mode::Plain,
            "[mokly/warning] MOKLY_LIFELINE must be stdin. Serve runs without a lifeline.\n",
        ),
        (
            Warning::NoPipe,
            Mode::Plain,
            "[mokly/warning] MOKLY_LIFELINE=stdin needs a pipe as standard input. Serve runs without a lifeline.\n",
        ),
        (
            Warning::Unsupported,
            Mode::Plain,
            "[mokly/warning] MOKLY_LIFELINE does not work on Windows. Serve runs without a lifeline.\n",
        ),
        (
            Warning::NoPipe,
            Mode::Rich,
            "  ! MOKLY_LIFELINE=stdin needs a pipe as standard input. Serve runs without a lifeline.\n",
        ),
    ] {
        assert_eq!(
            warning.line(&style(mode), &Redactor::default()),
            expected,
            "{warning:?} in {mode:?} mode"
        );
    }
}
