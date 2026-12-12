//! The renewals of the provider timeout: the renewal pass, and the renewals that a start records.

use std::sync::{Arc, Mutex};

use chrono::{DateTime, TimeDelta, Utc};
use mkc_agent_sandboxes::codes::ConnectCodeIssuerMock;
use mkc_agent_sandboxes::passes::service::SandboxPasses;
use mkc_branch_sandbox::outcome::{CheckoutOutcome, CheckoutSource, InstallOutcome, ResumeOutcome};
use mkc_branch_sandbox::provider::BranchSandboxProviderMock;
use mkc_branch_sandbox::request::ConnectCode;
use mkc_github_interface::credentials::{Secret, TokensMock};
use mkc_store_interface::agent_sandboxes::{BranchSandboxSetup, SandboxEndCause};
use mkc_store_interface::store::{Callback, Store};
use sandbox_interface::ProviderRef;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::support::clock::{base, time};
use crate::support::database::{Fixture, project};
use crate::support::requests::CLONE_TOKEN;
use crate::support::workers::{passes, start_jobs, until};

#[tokio::test(start_paused = true)]
async fn the_renewal_pass_resumes_each_running_sandbox_due_and_ends_a_gone_one_as_lost() {
    let fixture = Fixture::new();
    let [due, gone, starting, recent] = [1, 2, 3, 4]
        .map(|number| fixture.insert(fixture.branch(project(1), number), number, base()));
    for sandbox in [due, gone, recent] {
        fixture.make_running(sandbox);
    }
    fixture.set_up(starting, BranchSandboxSetup::Cloning);
    fixture.renewed(recent, time(60));
    fixture.runtime.advance_to(time(299)).await;

    let mocks = Unimock::new((
        BranchSandboxProviderMock::resume
            .some_call(matching!((sandbox) if sandbox.as_str() == "sbx-1"))
            .returns(Ok(ResumeOutcome::Running)),
        BranchSandboxProviderMock::resume
            .some_call(matching!((sandbox) if sandbox.as_str() == "sbx-2"))
            .returns(Ok(ResumeOutcome::Gone)),
    ));
    passes(&fixture, &mocks).run_once().await;

    let rows = [due, gone, starting, recent].map(|sandbox| {
        let row = fixture.row(sandbox);
        (row.state, row.end_cause, row.renewed_at)
    });
    assert_eq!(
        rows,
        [
            ("running".into(), None, Some(time(299))),
            ("ended".into(), Some("lost".into()), None),
            ("starting".into(), None, None),
            ("running".into(), None, Some(time(60))),
        ]
    );
    for session in gone.branch.sessions {
        assert_eq!(fixture.causes(session), [SandboxEndCause::Lost]);
    }
}

/// The newest renewal of a record, read in a transaction of its own.
fn renewed_at(store: &dyn Store, id: Uuid) -> Option<DateTime<Utc>> {
    let mut renewed = None;
    store
        .read(&mut Callback(&mut |queries| {
            renewed = queries
                .agent_branch_sandbox(id)?
                .and_then(|record| record.renewed_at);
            Ok(())
        }))
        .unwrap();
    renewed
}

#[tokio::test(start_paused = true)]
async fn a_start_records_a_renewal_after_each_provider_step_at_the_time_before_its_call() {
    let fixture = Fixture::new();
    let sandbox = fixture.insert(fixture.branch(project(1), 1), 1, base());
    fixture.online(sandbox, base());
    let seen = Arc::new(Mutex::new(Vec::new()));
    let step = {
        let (store, runtime, seen) = (fixture.store.clone(), fixture.runtime.clone(), seen.clone());
        Arc::new(move |minutes: i64| {
            seen.lock()
                .unwrap()
                .push(renewed_at(store.as_ref(), sandbox.id));
            runtime.spend(TimeDelta::minutes(minutes));
        })
    };
    let (resume, check_out, connect, install) = (step.clone(), step.clone(), step.clone(), step);
    let mocks = Unimock::new((
        BranchSandboxProviderMock::create
            .next_call(matching!(_))
            .returns(Ok(ProviderRef::new("sbx-1"))),
        BranchSandboxProviderMock::resume
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                resume(1);
                Ok(ResumeOutcome::Running)
            })),
        TokensMock::repository_read
            .next_call(matching!(41, 141))
            .returns(Ok(Secret::new(CLONE_TOKEN.into()))),
        BranchSandboxProviderMock::check_out
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, _, _| {
                check_out(10);
                Ok(CheckoutOutcome::CheckedOut {
                    source: CheckoutSource::StartBranch,
                })
            })),
        ConnectCodeIssuerMock::issue
            .next_call(matching!(_))
            .returns(Ok(ConnectCode::new("code-1"))),
        BranchSandboxProviderMock::start_connect
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, _, _| {
                connect(1);
                Ok(())
            })),
        BranchSandboxProviderMock::install
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, _, _| {
                install(10);
                Ok(InstallOutcome::Installed)
            })),
    ));

    let jobs = start_jobs(&fixture, &mocks, 1);
    until(&fixture, "the start", || {
        fixture.row(sandbox).state != "starting"
    })
    .await;
    jobs.stop().await;

    assert_eq!(
        *seen.lock().unwrap(),
        [None, Some(time(0)), Some(time(60)), Some(time(660))],
        "the newest renewal when the resume, the check out, the connect and the install begin"
    );
    let row = fixture.row(sandbox);
    assert_eq!(
        (row.state.as_str(), row.renewed_at),
        ("running", Some(time(720)))
    );
}
