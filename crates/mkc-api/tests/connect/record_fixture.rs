//! The sandbox records of the connect tests. Each sandbox has an agent branch of its own, and the
//! sandbox `SANDBOX` has the branch `topic/work`.

use chrono::{DateTime, Utc};
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_sandboxes::{NewBranchSandbox, SandboxEndCause};
use mkc_store_interface::agent_sessions::{AgentBranch, SessionActor, SessionStart};
use serde_json::Value;
use uuid::Uuid;

use super::fixture::{BRANCH, Harness, PROJECT, SANDBOX, body, now};

/// The agent branch of `sandbox`.
pub(super) fn branch_of(sandbox: Uuid) -> String {
    if sandbox == SANDBOX {
        BRANCH.into()
    } else {
        format!("{BRANCH}-{}", sandbox.as_u128())
    }
}

/// An exchange body for a code of `sandbox`, on the sandbox's branch.
pub(super) fn body_of(sandbox: Uuid, code: &str) -> Value {
    let mut value = body(code);
    value["branch"] = branch_of(sandbox).into();
    value
}

impl Harness {
    /// Give `sandbox` a record that has not ended, on its own agent branch, unless it has one.
    pub(super) fn record(&self, sandbox: Uuid) {
        let offset = |by: u128| Uuid::from_u128(sandbox.as_u128() + by);
        let starter = SessionActor {
            id: offset(1_000).into(),
            name: "Starter".into(),
        };
        self.transaction(|queries| {
            if queries.agent_sandbox_binding(sandbox)?.is_some() {
                return Ok(());
            }
            queries.insert_agent_branch(&AgentBranch {
                id: offset(2_000),
                project_id: PROJECT,
                name: branch_of(sandbox),
                start_branch: "main".into(),
                creator: starter.clone(),
                created_at: now(),
            })?;
            queries.insert_agent_session(&SessionStart {
                id: offset(3_000),
                project_id: PROJECT,
                agent_branch_id: offset(2_000),
                agent: SessionAgent::Claude,
                starter: starter.clone(),
                created_at: now(),
            })?;
            let inserted = queries.insert_agent_branch_sandbox(&NewBranchSandbox {
                id: sandbox,
                project_id: PROJECT,
                agent_branch_id: offset(2_000),
                restart: false,
                trigger_session_id: offset(3_000),
                operation_id: offset(4_000),
                job_id: offset(5_000),
                interval_id: offset(6_000),
                at: now(),
            })?;
            assert!(inserted, "a new branch holds no record");
            Ok(())
        });
    }

    /// End the record of `sandbox` at `at`.
    pub(super) fn end_record(&self, sandbox: Uuid, at: DateTime<Utc>) {
        let job = Uuid::from_u128(sandbox.as_u128() + 7_000);
        let lost = SandboxEndCause::Lost;
        assert!(
            self.transaction(|queries| queries.end_agent_branch_sandbox(sandbox, at, lost, job))
        );
    }
}
