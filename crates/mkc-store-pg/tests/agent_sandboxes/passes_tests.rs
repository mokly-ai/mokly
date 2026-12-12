//! The worker's lost detection, timeout renewal and reconciler reads.

use std::net::{Ipv4Addr, SocketAddr};

use mkc_store_interface::agent_sandbox_jobs::{SandboxCandidate, SandboxRenewal};
use mkc_store_interface::agent_sandboxes::{
    BranchSandbox, BranchSandboxSetup, BranchSandboxState, SandboxEnd, SandboxEndCause, SandboxJob,
    SandboxJobKind,
};
use mkc_store_interface::connect_link::{ConnectLink, ConnectPlatform};
use mkc_store_interface::error::Result;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use super::support::{PROJECT, WORKSPACE, branch, database, new_sandbox, time};

fn id(number: u128) -> Uuid {
    Uuid::from_u128(number)
}

fn candidate(number: u128) -> SandboxCandidate {
    SandboxCandidate {
        id: id(1000 + number),
        workspace: WORKSPACE,
        project_id: PROJECT,
        agent_branch_id: branch(number).id,
    }
}

/// How far the create job of a test record goes.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Progress {
    /// The create job is pending.
    Starting,
    /// The create job set the provider reference `sbx-{number}`.
    Created,
    /// The create job set the provider reference and finished.
    Running,
    /// The create job finished without a provider reference.
    RunningWithoutProvider,
}

/// Insert record `number` of branch `number` and move its create job to `progress`.
fn record(queries: &mut dyn Queries, number: u128, progress: Progress) -> Result<()> {
    let sandbox = new_sandbox(number, branch(number), time(0));
    let job = sandbox.job_id;
    assert!(queries.insert_agent_branch_sandbox(&sandbox)?);
    if matches!(progress, Progress::Created | Progress::Running) {
        let provider = format!("sbx-{number}");
        assert!(queries.set_agent_sandbox_provider_ref(sandbox.id, job, &provider)?);
    }
    if matches!(
        progress,
        Progress::Running | Progress::RunningWithoutProvider
    ) {
        assert!(queries.set_agent_sandbox_setup(sandbox.id, job, BranchSandboxSetup::Done)?);
        assert!(queries.finish_agent_sandbox_job(sandbox.id, job)?);
    }
    Ok(())
}

/// Insert link `number` of record `sandbox`, offline from `at`.
fn link(queries: &mut dyn Queries, number: u128, sandbox: u128, at: i64) -> Result<()> {
    let name = branch(sandbox).name;
    queries.insert_connect_link(&ConnectLink {
        id: id(number),
        sandbox_id: id(1000 + sandbox),
        project_id: PROJECT,
        branch: name.into(),
        token_hash: format!("{number:064x}"),
        link_version: 1,
        mokly_version: "1.2.3".into(),
        platform: ConnectPlatform::Linux,
        machine_label: "sandbox".into(),
        checkout_id: "0123456789abcdef".into(),
        head_sha: "a".repeat(40),
        checkout_branch: Some(name.into()),
        created_at: time(at),
    })
}

#[test]
fn lost_detection_finds_running_records_with_an_offline_link() {
    let db = database();
    let address = SocketAddr::from((Ipv4Addr::LOCALHOST, 8090));
    let replica = id(800);
    db.write(|queries| {
        record(queries, 1, Progress::Starting)?;
        record(queries, 2, Progress::Starting)?;
        for number in 3..=5 {
            record(queries, number, Progress::Running)?;
        }
        link(queries, 701, 1, 10)?;

        link(queries, 703, 3, 50)?;
        link(queries, 704, 4, 40)?;
        assert!(
            queries
                .claim_connect_socket(id(704), replica, address, time(41))?
                .is_some()
        );
        link(queries, 705, 5, 30)?;
        assert!(queries.replace_connect_link(id(1005), time(31))?);
        link(queries, 706, 5, 31)?;
        assert!(
            queries
                .claim_connect_socket(id(706), replica, address, time(32))?
                .is_some()
        );
        assert_eq!(queries.offline_agent_sandboxes(time(49))?, []);
        assert_eq!(queries.offline_agent_sandboxes(time(50))?, [candidate(3)]);
        Ok(())
    });
}

#[test]
fn renewals_and_the_reconciler_read_only_records_that_hold_a_sandbox() {
    let db = database();
    let renewal = |number: u128| SandboxRenewal {
        id: id(1000 + number),
        provider_ref: format!("sbx-{number}"),
    };
    db.write(|queries| {
        record(queries, 1, Progress::Running)?;
        record(queries, 2, Progress::Created)?;
        record(queries, 3, Progress::RunningWithoutProvider)?;
        record(queries, 4, Progress::Created)?;
        assert!(queries.pause_agent_branch_sandbox(id(1004), time(5), id(3104))?);
        assert_eq!(
            queries.agent_sandbox_renewals_due(time(60))?,
            [renewal(1), renewal(2)]
        );
        assert!(queries.record_agent_sandbox_renewal(id(1001), time(60), id(4101))?);
        assert!(queries.record_agent_sandbox_renewal(id(1001), time(55), id(4102))?);
        assert!(
            !queries.record_agent_sandbox_renewal(id(1004), time(60), id(4103))?,
            "paused"
        );
        assert_eq!(queries.agent_sandbox_renewals_due(time(59))?, [renewal(2)]);
        assert_eq!(
            queries.agent_sandbox_renewals_due(time(60))?,
            [renewal(1), renewal(2)]
        );

        assert!(queries.agent_sandbox_held(id(1002), id(2002))?);
        assert!(
            !queries.agent_sandbox_held(id(1002), id(2001))?,
            "another operation"
        );
        assert!(
            !queries.agent_sandbox_held(id(1009), id(2009))?,
            "no record"
        );
        let lost = SandboxEndCause::Lost;
        assert!(queries.end_agent_branch_sandbox(id(1002), time(70), lost, id(3102))?);
        assert!(
            !queries.agent_sandbox_held(id(1002), id(2002))?,
            "ended record"
        );
        Ok(())
    });
}

#[test]
fn a_renewal_after_the_timeout_end_closes_the_interval_there_and_opens_one_at_its_time() {
    let db = database();
    let interval = |queries: &mut dyn Queries, number: u128| {
        let interval = queries.lock_agent_sandbox_interval(id(number)).unwrap();
        interval.map(|interval| (interval.started_at, interval.ended_at))
    };
    db.write(|queries| {
        record(queries, 1, Progress::Running)?;
        assert!(queries.record_agent_sandbox_renewal(id(1001), time(600), id(4101))?);
        assert_eq!(interval(queries, 4101), None, "a renewal before the end");
        assert!(queries.record_agent_sandbox_renewal(id(1001), time(1600), id(4102))?);
        assert!(queries.record_agent_sandbox_renewal(id(1001), time(1550), id(4103))?);
        assert_eq!(
            [4001, 4102, 4103].map(|number| interval(queries, number)),
            [
                Some((time(0), Some(time(1500)))),
                Some((time(1600), None)),
                None
            ]
        );
        let record = queries.agent_branch_sandbox(id(1001))?;
        assert_eq!(
            record.and_then(|record| record.renewed_at),
            Some(time(1600))
        );
        Ok(())
    });
}

#[test]
fn the_read_of_a_record_by_its_id_gives_its_state_and_job_also_after_its_end() {
    let db = database();
    db.write(|queries| {
        record(queries, 1, Progress::Created)?;
        assert_eq!(
            queries.agent_branch_sandbox(id(1001))?,
            Some(BranchSandbox {
                id: id(1001),
                project_id: PROJECT,
                agent_branch_id: branch(1).id,
                state: BranchSandboxState::Starting,
                setup: BranchSandboxSetup::Cloning,
                restart: false,
                trigger_session_id: branch(1).session,
                operation_id: id(2001),
                provider_ref: Some("sbx-1".into()),
                created_at: time(0),
                unpaused_at: Some(time(0)),
                reader_at: None,
                renewed_at: None,
                end: None,
                job: Some(SandboxJob {
                    kind: SandboxJobKind::Create,
                    id: id(3001),
                    claimed_until: None,
                    attempts: 0,
                }),
            })
        );
        let lost = SandboxEndCause::Lost;
        assert!(queries.end_agent_branch_sandbox(id(1001), time(70), lost, id(3101))?);
        let ended = queries.agent_branch_sandbox(id(1001))?;
        assert_eq!(
            ended.map(|record| (record.state, record.end, record.job)),
            Some((
                BranchSandboxState::Ended,
                Some(SandboxEnd {
                    at: time(70),
                    cause: lost
                }),
                Some(SandboxJob {
                    kind: SandboxJobKind::Destroy,
                    id: id(3101),
                    claimed_until: None,
                    attempts: 0,
                })
            ))
        );
        assert_eq!(queries.agent_branch_sandbox(id(1009))?, None, "no record");
        Ok(())
    });
}
