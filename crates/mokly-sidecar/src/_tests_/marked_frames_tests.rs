//! Frames and other text of one output come apart, for each way to cut the output.

use std::collections::VecDeque;
use std::sync::{Arc, Mutex};

use unimock::{MockFn, Unimock, matching};

use crate::process_io::{FrameInput, FrameInputMock};
use crate::workers::DiagnosticsMock;

use super::{MarkedFrames, PIECE};

/// The frames and the diagnostics of an output that comes in pieces of `size` bytes.
fn read(output: &[u8], size: usize) -> (String, Vec<String>) {
    let chunks: VecDeque<_> = output.chunks(size).map(<[u8]>::to_vec).collect();
    let chunks = Mutex::new(chunks);
    let input = Unimock::new(
        FrameInputMock::read
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, buffer| {
                let chunk = chunks.lock().unwrap().pop_front().unwrap_or_default();
                buffer[..chunk.len()].copy_from_slice(&chunk);
                Ok(chunk.len())
            })),
    );
    let lines = Arc::new(Mutex::new(Vec::new()));
    let emitted = lines.clone();
    let diagnostics = Unimock::new(DiagnosticsMock::emit.stub(|each| {
        each.call(matching!(_))
            .answers_arc(Arc::new(move |_, text| {
                emitted.lock().unwrap().push(text.joined());
            }));
    }));
    let mut reader = MarkedFrames::new(Box::new(input), Arc::new(diagnostics));
    let (mut frames, mut buffer) = (Vec::new(), vec![0; size]);
    loop {
        match reader.read(&mut buffer).unwrap() {
            0 => break,
            count => frames.extend_from_slice(&buffer[..count]),
        }
    }
    let lines = lines.lock().unwrap().clone();
    (String::from_utf8(frames).unwrap(), lines)
}

#[test]
fn only_marked_text_is_a_frame() {
    for size in [1, 2, 3, 16, 4096] {
        let (frames, lines) = read(
            "{\"id\":0}\n\u{1e}{\"id\":1}\n\nno end é\u{1e}{\"id\":2}\n\u{1e}{broken\nlast"
                .as_bytes(),
            size,
        );
        assert_eq!(frames, "{\"id\":1}\n{\"id\":2}\n{broken\n", "{size}");
        assert_eq!(lines, ["{\"id\":0}", "no end é", "last"], "{size}");
    }
}

/// The core then names the two versions.
#[test]
fn the_first_answer_of_a_sidecar_of_an_earlier_version_is_a_frame() {
    let hello = r#"{"id":0,"result":{"version":"0.1.0"}}"#;
    for size in [1, 7, 4096] {
        let output = format!("start\n{hello}\n{hello}\n");
        let (frames, lines) = read(output.as_bytes(), size);
        assert_eq!(frames, format!("{hello}\n"), "{size}");
        assert_eq!(lines, ["start", hello], "{size}");
        let (frames, lines) = read(format!("\u{1e}{{}}\n{hello}\n").as_bytes(), size);
        assert_eq!(frames, "{}\n", "{size}");
        assert_eq!(lines, [hello], "{size}");
    }
}

#[test]
fn a_long_line_of_text_stays_bounded() {
    let long = "x".repeat(PIECE - 1);
    let text = format!("{long}é\n\u{1e}frame");
    for size in [1000, PIECE, text.len()] {
        let (frames, lines) = read(text.as_bytes(), size);
        assert_eq!(frames, "frame");
        assert!(lines == [long.as_str(), "é"], "{size}");
    }
}
