//! The order of turn and sandbox events when a record ends.

#![allow(clippy::unwrap_used)]

use chrono::{DateTime, Utc};
use mkc_store_interface::agent_sandbox_jobs::AgentSandboxJobsMock;
use unimock::{MockFn, Unimock, matching};

use crate::turns::SandboxTurnsMock;

use uuid::Uuid;

use super::{RecordKey, SandboxEndCause, end_locked};

const SANDBOX: Uuid = Uuid::from_u128(10);
const BRANCH: Uuid = Uuid::from_u128(12);
const JOB: Uuid = Uuid::from_u128(13);
const AT: DateTime<Utc> = DateTime::UNIX_EPOCH;

#[test]
fn a_record_end_settles_its_turns_before_appending_sandbox_events() {
    let key = RecordKey {
        id: SANDBOX,
        project_id: Uuid::from_u128(11).into(),
        branch_id: BRANCH,
    };
    let cause = SandboxEndCause::Lost;
    let mut queries = Unimock::new((
        AgentSandboxJobsMock::end_agent_branch_sandbox
            .next_call(matching!((&SANDBOX, when, SandboxEndCause::Lost, &JOB) if *when == AT))
            .returns(Ok(true)),
        SandboxTurnsMock::sandbox_ended
            .next_call(matching!((_, &SANDBOX, &BRANCH, when) if *when == AT))
            .returns(Ok(())),
        AgentSandboxJobsMock::append_agent_sandbox_events
            .next_call(matching!((&BRANCH, when, SandboxEndCause::Lost) if *when == AT))
            .returns(Ok(2)),
    ));
    let turns = queries.clone();

    assert!(end_locked(&mut queries, Some(&turns), key, cause, AT, JOB).unwrap());
}
