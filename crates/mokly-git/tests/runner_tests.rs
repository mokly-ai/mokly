//! Real Git execution, bounded output and exit classification.

use std::sync::Arc;

use mokly_git::command::{DEFAULT_OUTPUT_LIMIT, ProcessMode, Request, Runner};
use mokly_git::control::{SystemClock, Token};
use mokly_git::error::Error;
use mokly_git::system::SystemRunner;
use mokly_platform::processes::SystemProcessGroups;

#[expect(dead_code, reason = "these cases compose their own runner and request")]
mod support;
use support::Fixture;

#[test]
fn git_output_is_bounded_and_failures_are_typed() {
    for process_mode in [ProcessMode::FullTree, ProcessMode::PlainGroup] {
        let runner: &dyn Runner = &SystemRunner {
            clock: Arc::new(SystemClock::default()),
            cancellation: Arc::new(Token::default()),
            groups: Arc::new(SystemProcessGroups),
        };
        let request = Request {
            process_mode,
            directory: std::env::current_dir().unwrap(),
            args: vec!["--version".into()],
            stdin: vec![],
            output_limit: 1024,
            stderr_limit: 1024 * 1024,
        };
        let output = runner.run(&request).unwrap();
        assert!(output.stdout.starts_with(b"git version "));
        assert!(matches!(
            runner.run(&Request {
                output_limit: 1,
                stderr_limit: 1024 * 1024,
                ..request.clone()
            }),
            Err(Error::OutputLimit { limit: 1 })
        ));
        let mut streamed = Vec::new();
        runner
            .stream(
                &Request {
                    output_limit: 1,
                    ..request.clone()
                },
                &mut streamed,
            )
            .unwrap();
        assert_eq!(streamed, output.stdout);
        assert!(matches!(
            runner.run(&Request {
                args: vec!["not-a-git-command".into()],
                ..request
            }),
            Err(Error::CommandFailed { .. })
        ));
    }
}

#[test]
fn a_stream_passes_more_than_the_capture_bound() {
    let runner: &dyn Runner = &SystemRunner {
        clock: Arc::new(SystemClock::default()),
        cancellation: Arc::new(Token::default()),
        groups: Arc::new(SystemProcessGroups),
    };
    let bytes = DEFAULT_OUTPUT_LIMIT + 1;
    let fixture = Fixture::new();
    std::fs::write(fixture.root().join("large"), vec![b'x'; bytes]).unwrap();
    fixture.git(&["add", "large"]);
    let request = Request {
        process_mode: ProcessMode::PlainGroup,
        directory: fixture.root().to_owned(),
        args: vec!["cat-file".into(), "blob".into(), ":large".into()],
        stdin: vec![],
        output_limit: DEFAULT_OUTPUT_LIMIT,
        stderr_limit: 1024,
    };

    let mut streamed = Vec::new();
    runner.stream(&request, &mut streamed).unwrap();
    assert_eq!(streamed.len(), bytes);
}
