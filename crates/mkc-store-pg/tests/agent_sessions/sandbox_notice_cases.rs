//! The `agent-branch` notices of a branch's sandbox record, for the agent notice test.

#![allow(clippy::unwrap_used)]

use diesel::PgConnection;
use mkc_domain::ids::ProjectId;
use mkc_store_interface::agent_sandboxes::{BranchSandboxSetup, NewBranchSandbox, SandboxEndCause};
use mkc_store_interface::error::Result;
use mkc_store_interface::store::{Callback, Queries, Store};
use uuid::Uuid;

use super::activity_notice_cases::record_activity_cases;
use super::notice_cases::{Case, agent_branch_notice, agent_event_notice, record_case, time};

fn write(store: &dyn Store, mut work: impl FnMut(&mut dyn Queries) -> Result<bool>) {
    store
        .transaction(&mut Callback(&mut |queries| {
            assert!(work(queries)?);
            Ok(())
        }))
        .unwrap();
}

/// Record the sandbox cases of `branch`, whose one session `session` has two events: a record
/// write sends a notice when it changes the state or the setup step, and an end with its
/// `sandbox` event also sends the event's notice.
pub(super) fn record_sandbox_cases(
    store: &dyn Store,
    connection: &mut PgConnection,
    project: ProjectId,
    (branch, session): (Uuid, Uuid),
    cases: &mut Vec<Case>,
) {
    let (record, job) = (Uuid::now_v7(), Uuid::now_v7());
    write(store, |queries| {
        queries.insert_agent_branch_sandbox(&NewBranchSandbox {
            id: record,
            project_id: project,
            agent_branch_id: branch,
            restart: false,
            trigger_session_id: session,
            operation_id: Uuid::now_v7(),
            job_id: job,
            interval_id: Uuid::now_v7(),
            at: time(7),
        })
    });
    let notice = vec![agent_branch_notice(branch)];
    record_case(connection, project, "sandbox insert", notice.clone(), cases);

    write(store, |queries| {
        queries.set_agent_sandbox_setup(record, job, BranchSandboxSetup::Installing)
    });
    record_case(connection, project, "sandbox setup", notice.clone(), cases);

    write(store, |queries| {
        queries.claim_agent_sandbox_jobs(time(8), time(9), 1)?;
        queries.set_agent_sandbox_provider_ref(record, job, "sbx-1")?;
        queries.record_agent_sandbox_renewal(record, time(8), Uuid::now_v7())?;
        queries.record_agent_sandbox_reader(branch, time(8))
    });
    record_case(
        connection,
        project,
        "sandbox claim, provider, renewal and reader",
        vec![],
        cases,
    );

    write(store, |queries| {
        queries.set_agent_sandbox_setup(record, job, BranchSandboxSetup::Done)
    });
    record_case(
        connection,
        project,
        "sandbox setup done",
        notice.clone(),
        cases,
    );
    write(store, |queries| {
        queries.finish_agent_sandbox_job(record, job)
    });
    record_case(
        connection,
        project,
        "sandbox running",
        notice.clone(),
        cases,
    );
    record_activity_cases(store, connection, project, (record, session), cases);
    write(store, |queries| {
        queries.pause_agent_branch_sandbox(record, time(10), Uuid::now_v7())
    });
    record_case(connection, project, "sandbox pause", notice.clone(), cases);

    write(store, |queries| {
        let lost = SandboxEndCause::Lost;
        queries.end_agent_branch_sandbox(record, time(11), lost, Uuid::now_v7())?;
        Ok(queries.append_agent_sandbox_events(branch, time(11), lost)? == 1)
    });
    record_case(
        connection,
        project,
        "sandbox end",
        vec![agent_branch_notice(branch), agent_event_notice(session, 3)],
        cases,
    );
}
