//! After a dispatch, supervisor files settle an ambiguous launcher reply.

use mkc_build_interface::outcome::BuildOutcome;
use sandbox_interface::{Error, SandboxProcessOutput};

use crate::failure::Failure;
use crate::supervisor::{EXIT_FILE, HEARTBEAT_FILE};

use super::fixtures::request;
use super::publish_script::{PublishScript, content, missing};
use super::script::{Call, complete};
use super::support::Harness;

#[tokio::test(start_paused = true)]
async fn a_started_supervisor_can_finish_after_an_ambiguous_launcher_reply() {
    for (scenario, reply) in [
        (
            "lost reply",
            Err(Error::internal_message("lost launcher reply")),
        ),
        ("timeout", Ok(SandboxProcessOutput::default())),
        (
            "signal",
            Ok(SandboxProcessOutput {
                exited: false,
                exit_code: Some(137),
                ..Default::default()
            }),
        ),
        (
            "overflow",
            Ok(SandboxProcessOutput {
                exited: true,
                exit_code: Some(1),
                stdout_overflowed: true,
                ..Default::default()
            }),
        ),
    ] {
        let mut ready = false;
        let script = PublishScript::new(move |file, read| {
            let bytes = match file {
                EXIT_FILE if !ready => return Err(missing()),
                EXIT_FILE => b"0\n".as_slice(),
                HEARTBEAT_FILE => {
                    ready = true;
                    b"1\n"
                }
                _ => b"",
            };
            Ok(content(read, bytes))
        })
        .with_reply(reply);
        let harness = Harness::new(request(), publish_calls(script));
        let outcome = harness.run().await;
        assert!(
            matches!(outcome, BuildOutcome::Completed),
            "{scenario}: {outcome:?}"
        );
        assert!(
            harness
                .chunks
                .lock()
                .unwrap()
                .iter()
                .any(|chunk| chunk.bytes == b"exit 0\n")
        );
    }
}

#[tokio::test(start_paused = true)]
async fn a_complete_nonzero_launcher_exit_is_a_definite_launch_failure() {
    let script = PublishScript::failed_launch(1);
    let outcome = Harness::new(request(), publish_calls(script)).run().await;
    let BuildOutcome::Infrastructure(error) = outcome else {
        panic!("expected a launcher failure, got {outcome:?}");
    };
    assert!(matches!(
        error.source_ref().downcast_ref::<Failure>(),
        Some(Failure::SupervisorLaunch)
    ));
}

fn publish_calls(script: PublishScript) -> Vec<Call> {
    let mut calls = complete();
    let publish = calls.pop().unwrap().supervised_by(script);
    calls.push(publish);
    calls
}
