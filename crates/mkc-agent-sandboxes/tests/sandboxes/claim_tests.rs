//! The job of a record and its claim: a job stops when its record gets another job, and a stop
//! of the job loop gives the claims back.

use std::sync::Arc;
use std::time::Duration;

use mkc_branch_sandbox::outcome::{CheckoutOutcome, CheckoutSource, ResumeOutcome};
use mkc_branch_sandbox::provider::BranchSandboxProviderMock;
use mkc_branch_sandbox::request::CheckoutRequest;
use mkc_github_interface::credentials::{Secret, TokensMock};
use mkc_store_interface::store::{Callback, Store};
use sandbox_interface::ProviderRef;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::support::clock::{base, time};
use crate::support::database::{Fixture, project};
use crate::support::records::sandbox_id;
use crate::support::requests::{CLONE_TOKEN, correlation};
use crate::support::workers::{start_jobs, until};

/// The pause job that another transaction gives the record during its check out.
const PAUSE: Uuid = Uuid::from_u128(9001);

#[tokio::test(start_paused = true)]
async fn a_job_stops_at_once_when_its_record_has_another_job() {
    let fixture = Fixture::new();
    let sandbox = fixture.insert(fixture.branch(project(1), 1), 1, base());
    let store = fixture.store.clone();
    let pause_during_check_out = move |_: &Unimock, _: ProviderRef, _: CheckoutRequest| {
        pause_record(store.as_ref());
        Ok(CheckoutOutcome::CheckedOut {
            source: CheckoutSource::StartBranch,
        })
    };
    let mocks = Unimock::new((
        BranchSandboxProviderMock::create
            .next_call(matching!((record) if *record == correlation(1, 1)))
            .returns(Ok(ProviderRef::new("sbx-1"))),
        BranchSandboxProviderMock::resume
            .next_call(matching!((sandbox) if sandbox.as_str() == "sbx-1"))
            .returns(Ok(ResumeOutcome::Running)),
        TokensMock::repository_read
            .next_call(matching!(41, 141))
            .returns(Ok(Secret::new(CLONE_TOKEN.into()))),
        BranchSandboxProviderMock::check_out
            .next_call(matching!(_))
            .answers_arc(Arc::new(pause_during_check_out)),
        BranchSandboxProviderMock::pause
            .next_call(matching!((sandbox) if sandbox.as_str() == "sbx-1"))
            .returns(Ok(())),
    ));

    let jobs = start_jobs(&fixture, &mocks, 1);
    until(&fixture, "the pause", || fixture.row(sandbox).job.is_none()).await;
    jobs.stop().await;

    let row = fixture.row(sandbox);
    assert_eq!(
        (row.state.as_str(), row.setup.as_str()),
        ("paused", "cloning"),
        "the create job wrote nothing after the pause"
    );
}

/// Pause record 1 with the job `PAUSE`, as the limit of two or the meter does.
fn pause_record(store: &dyn Store) {
    store
        .transaction(&mut Callback(&mut |queries| {
            assert!(queries.pause_agent_branch_sandbox(sandbox_id(1), base(), PAUSE)?);
            Ok(())
        }))
        .unwrap();
}

#[tokio::test(start_paused = true)]
async fn a_stop_of_the_job_loop_gives_back_the_claims_of_its_jobs() {
    let fixture = Fixture::new();
    let sandbox = fixture.insert(fixture.branch(project(1), 1), 1, time(-600));
    fixture.make_running(sandbox);
    let pause = Uuid::from_u128(9002);
    fixture.pause(sandbox, time(-300), pause);
    fixture.finish(sandbox, pause);
    let resume = Uuid::from_u128(9003);
    fixture.resume(sandbox, base(), resume);
    let mocks = Unimock::new(
        BranchSandboxProviderMock::resume
            .next_call(matching!((sandbox) if sandbox.as_str() == "sbx-1"))
            .returns(Ok(ResumeOutcome::Running)),
    );

    let jobs = start_jobs(&fixture, &mocks, 4);
    tokio::time::sleep(Duration::from_secs(30)).await;
    assert!(
        fixture.row(sandbox).job_claimed_until.is_some(),
        "the job runs"
    );
    jobs.stop().await;

    let row = fixture.row(sandbox);
    assert_eq!(
        (
            row.state.as_str(),
            row.job.as_deref(),
            row.job_id,
            row.job_claimed_until,
            row.job_attempts
        ),
        ("starting", Some("resume"), Some(resume), None, 0),
        "the release gives back the attempt of the claim"
    );
}
