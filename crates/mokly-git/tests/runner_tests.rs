//! Real Git execution, bounded output and exit classification.

use std::fs::{self, File};
use std::sync::Arc;
use std::time::{Duration, SystemTime};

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
    fs::write(fixture.root().join("large"), vec![b'x'; bytes]).unwrap();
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

#[test]
fn a_status_of_a_touched_file_leaves_the_index_alone() {
    let runner: &dyn Runner = &SystemRunner {
        clock: Arc::new(SystemClock::default()),
        cancellation: Arc::new(Token::default()),
        groups: Arc::new(SystemProcessGroups),
    };
    let fixture = Fixture::new();
    fixture.write("page.html", b"page");
    fixture.commit();
    // The index now holds another time than the file, which a status refreshes
    // when it can take the lock.
    File::options()
        .write(true)
        .open(fixture.root().join("page.html"))
        .and_then(|file| file.set_modified(SystemTime::now() - Duration::from_secs(3600)))
        .unwrap();
    let index = fixture.root().join(".git/index");
    let before = fs::read(&index).unwrap();

    let status = runner
        .run(&Request {
            process_mode: ProcessMode::FullTree,
            directory: fixture.root().to_owned(),
            args: vec!["status".into(), "--porcelain=v1".into()],
            stdin: vec![],
            output_limit: 1024,
            stderr_limit: 1024,
        })
        .unwrap();

    assert_eq!(status.stdout, b"");
    assert!(
        fs::read(&index).unwrap() == before,
        "the status wrote the index"
    );
}
