//! Fixed Git argv, repository scope, status records and explicit cancellation.

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_git::command::{Output, RunnerMock};
use mokly_git::error;
use mokly_model::output::upload_fields::{FieldError, TextFault};
use unimock::{MockFn, Unimock, matching};

use crate::checkout::{Checkout, GitCheckout, Inspection};
use crate::error::Error;
use crate::hints::OutputHintsMock;
use crate::identity::ActionsContext;
use crate::status::status_paths;

fn output(value: &[u8]) -> Output {
    Output {
        stdout: value.to_vec(),
        stderr: Vec::new(),
    }
}
fn argv(values: &[&str]) -> Vec<OsString> {
    values.iter().map(OsString::from).collect()
}

#[test]
fn inspect_uses_the_git_root_and_forces_complete_status_regardless_of_git_settings() {
    let runner=Unimock::new((
        RunnerMock::run_cancellable.next_call(matching!((request,_) if request.args==argv(&["rev-parse","--show-toplevel"]) && request.directory==Path::new("/repo/nested"))).returns(Ok(output(b"/repo\n"))),
        RunnerMock::run_cancellable.next_call(matching!((request,_) if request.args==argv(&["rev-parse","--verify","HEAD^{commit}"]) && request.directory==Path::new("/repo"))).returns(Ok(output(format!("{}\n","a".repeat(40)).as_bytes()))),
        RunnerMock::run_cancellable.next_call(matching!((request,_) if request.args==argv(&["status","--porcelain=v1","-z","--untracked-files=all","--ignore-submodules=none","--renames"]))).returns(Ok(output(b" M source.txt\0?? temp/file\0R  renamed.txt\0old.txt\0 M submodule\0"))),
    ));
    let checkout: &dyn Checkout = &GitCheckout {
        runner: Arc::new(runner),
        hints: Arc::new(Unimock::new(
            OutputHintsMock::directories
                .next_call(matching!(_, _))
                .returns(vec!["site".to_owned()]),
        )),
    };
    let inspected = checkout
        .inspect(
            Path::new("/repo/nested"),
            &[PathBuf::from("/repo/temp")],
            &Unimock::new(()),
        )
        .unwrap();
    assert_eq!(
        inspected.changed_paths,
        ["old.txt", "renamed.txt", "source.txt", "submodule"]
    );
}

#[test]
fn nul_status_preserves_controls_spaces_and_both_rename_and_copy_paths() {
    assert!(status_paths(b"R  to name\0from\nname\0C  copy\0from\nname\0?? ").is_err());
    assert_eq!(
        status_paths(b"R  to name\0from\nname\0C  copy\0from\nname\0?? \xc3\xa9.txt\0").unwrap(),
        ["copy", "from\nname", "to name", "é.txt"]
    );
    for invalid in [b"bad".as_slice(), b" M \0R  to\0".as_slice()] {
        assert!(status_paths(invalid).is_err());
    }
}

#[test]
fn publication_prefers_origin_accepts_sole_remote_and_handles_detached_head() {
    for remotes in ["origin\nother\n", "only\n"] {
        let name = if remotes.starts_with("origin") {
            "origin"
        } else {
            "only"
        };
        let runner=Unimock::new((
            RunnerMock::run_cancellable.next_call(matching!((request,_) if request.args==argv(&["remote"]))).returns(Ok(output(remotes.as_bytes()))),
            RunnerMock::run_cancellable.next_call(matching!(_, _)).answers_arc(Arc::new(move |_,request,_|{assert_eq!(request.args,argv(&["remote","get-url","--",name]));Ok(output(b"git@example.com:group/project.git\n"))})),
            RunnerMock::run_cancellable.next_call(matching!((request,_) if request.args==argv(&["symbolic-ref","--quiet","--short","HEAD"]))).returns(Err(error::Error::CommandFailed {status:Some(1),stderr:Vec::new()})),
        ));
        let checkout: &dyn Checkout = &GitCheckout {
            runner: Arc::new(runner),
            hints: Arc::new(Unimock::new(())),
        };
        let inspection = Inspection {
            root: "/repo".into(),
            head_sha: "a".repeat(40),
            changed_paths: Vec::new(),
            build_directories: Vec::new(),
        };
        let publication = checkout
            .publication(
                &inspection,
                "0.14.0",
                None,
                &ActionsContext::default(),
                &Unimock::new(()),
            )
            .unwrap();
        assert_eq!(publication.branch.as_str(), "HEAD");
        assert_eq!(publication.head_sha, "a".repeat(40));
        assert_eq!(publication.repository.name, "project");
    }
}

#[test]
fn a_branch_that_the_metadata_cannot_hold_is_named_and_not_the_repository() {
    let long = "b".repeat(256);
    for (symbolic, actions, name, fault) in [
        (
            format!("{long}\n"),
            ActionsContext::default(),
            long.as_str(),
            TextFault::TooLong,
        ),
        (
            "local\n".to_owned(),
            ActionsContext {
                actions: Some("true".to_owned()),
                head_ref: Some("bad\tname".to_owned()),
                ..ActionsContext::default()
            },
            "bad\tname",
            TextFault::Control,
        ),
    ] {
        let checkout: &dyn Checkout = &GitCheckout {
            runner: Arc::new(Unimock::new(
                RunnerMock::run_cancellable
                    .next_call(matching!(_, _))
                    .returns(Ok(output(symbolic.as_bytes()))),
            )),
            hints: Arc::new(Unimock::new(())),
        };
        let inspection = Inspection {
            root: "/repo".into(),
            head_sha: "a".repeat(40),
            changed_paths: Vec::new(),
            build_directories: Vec::new(),
        };
        let error = checkout
            .publication(
                &inspection,
                "0.14.0",
                Some("github.com/acme/demo"),
                &actions,
                &Unimock::new(()),
            )
            .unwrap_err();
        assert!(
            matches!(&error, Error::Branch { source } if *source == FieldError::Branch { name: name.to_owned(), fault }),
            "{error}"
        );
    }
}

#[test]
fn a_branch_of_git_that_is_not_utf8_is_named_unless_actions_gives_the_name() {
    let pull_request = ActionsContext {
        actions: Some("true".to_owned()),
        head_ref: Some("topic".to_owned()),
        ..ActionsContext::default()
    };
    let publication = |actions: &ActionsContext| {
        let git = RunnerMock::run_cancellable
            .next_call(matching!(_, _))
            .returns(Ok(output(b"bad-\xff-name\n")));
        let checkout: &dyn Checkout = &GitCheckout {
            runner: Arc::new(Unimock::new(git)),
            hints: Arc::new(Unimock::new(())),
        };
        let inspection = Inspection {
            root: "/repo".into(),
            head_sha: "a".repeat(40),
            changed_paths: Vec::new(),
            build_directories: Vec::new(),
        };
        let repository = Some("github.com/acme/demo");
        checkout.publication(
            &inspection,
            "0.14.0",
            repository,
            actions,
            &Unimock::new(()),
        )
    };
    let error = publication(&ActionsContext::default()).unwrap_err();
    let expected = FieldError::Branch {
        name: "bad-\u{fffd}-name".to_owned(),
        fault: TextFault::NotUtf8,
    };
    assert!(
        matches!(&error, Error::Branch { source } if *source == expected),
        "{error}"
    );
    assert_eq!(publication(&pull_request).unwrap().branch.as_str(), "topic");
}

#[test]
fn ambiguous_remotes_git_failures_and_actual_cancellation_keep_separate_types() {
    let ambiguous = Unimock::new(
        RunnerMock::run_cancellable
            .next_call(matching!(_, _))
            .returns(Ok(output(b"one\ntwo\n"))),
    );
    let remote = |url: &[u8]| {
        Unimock::new((
            RunnerMock::run_cancellable
                .next_call(matching!(_, _))
                .returns(Ok(output(b"origin\n"))),
            RunnerMock::run_cancellable
                .next_call(matching!(_, _))
                .returns(Ok(output(url))),
        ))
    };
    let not_utf8 = remote(b"git@example.com:group/bad-\xff.git\n");
    let inspection = Inspection {
        root: "/repo".into(),
        head_sha: "a".repeat(40),
        changed_paths: Vec::new(),
        build_directories: Vec::new(),
    };
    for runner in [ambiguous, not_utf8, remote(b"\n")] {
        let checkout: &dyn Checkout = &GitCheckout {
            runner: Arc::new(runner),
            hints: Arc::new(Unimock::new(())),
        };
        assert!(matches!(
            checkout.publication(
                &inspection,
                "0.14.0",
                None,
                &ActionsContext::default(),
                &Unimock::new(())
            ),
            Err(Error::Repository)
        ));
    }
    for source in [
        error::Error::Cancelled,
        error::Error::CommandFailed {
            status: Some(1),
            stderr: b"secret response".to_vec(),
        },
    ] {
        let cancelled = matches!(&source, error::Error::Cancelled);
        let runner = Unimock::new(
            RunnerMock::run_cancellable
                .next_call(matching!(_, _))
                .returns(Err(source)),
        );
        let checkout: &dyn Checkout = &GitCheckout {
            runner: Arc::new(runner),
            hints: Arc::new(Unimock::new(())),
        };
        let error = checkout
            .inspect(Path::new("/repo"), &[], &Unimock::new(()))
            .unwrap_err();
        assert!(if cancelled {
            matches!(error, Error::Cancelled)
        } else {
            matches!(error, Error::Checkout)
        });
        assert!(!error.to_string().contains("secret"));
    }
}

#[test]
fn authenticated_reservation_paths_are_excluded_through_the_filesystem_boundary() {
    let runner = Unimock::new((
        RunnerMock::run_cancellable.next_call(matching!(_, _)).returns(Ok(output(b"/repo\n"))),
        RunnerMock::run_cancellable.next_call(matching!(_, _)).returns(Ok(output(format!("{}\n", "a".repeat(40)).as_bytes()))),
        RunnerMock::run_cancellable.next_call(matching!(_, _)).returns(Ok(output(b"?? .mokly-export-reservations/.owner\0?? .mokly-export-reservations/locks/site/.owner\0"))),
    ));
    let hints = Unimock::new(
        OutputHintsMock::reservations
            .next_call(matching!(_, _))
            .returns(vec![".mokly-export-reservations".to_owned()]),
    );
    let checkout: &dyn Checkout = &GitCheckout {
        runner: Arc::new(runner),
        hints: Arc::new(hints),
    };
    assert!(
        checkout
            .inspect(Path::new("/repo"), &[], &Unimock::new(()))
            .unwrap()
            .changed_paths
            .is_empty()
    );
}
