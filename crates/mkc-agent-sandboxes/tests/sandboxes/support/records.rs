//! Agent branches, sandbox records and their links, as the API and the link would write them.

use chrono::{DateTime, TimeDelta, Utc};
use mkc_domain::ids::ProjectId;
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_sandboxes::{BranchSandboxSetup, NewBranchSandbox, SandboxResume};
use mkc_store_interface::agent_sessions::{AgentBranch, SessionActor, SessionStart};
use uuid::Uuid;

use super::clock::base;
use super::database::Fixture;
use super::requests::reference;

/// A seeded agent branch with its two sessions.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Branch {
    /// The number that gives the branch its ID and its name.
    pub(crate) number: u128,
    /// The branch ID.
    pub(crate) id: Uuid,
    /// The project of the branch.
    pub(crate) project: ProjectId,
    /// The two sessions of the branch.
    pub(crate) sessions: [Uuid; 2],
}

/// A sandbox record of a branch and the IDs that its number gives it.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Sandbox {
    /// The number of the record.
    pub(crate) number: u128,
    /// The record ID.
    pub(crate) id: Uuid,
    /// The branch of the record.
    pub(crate) branch: Branch,
    /// The ID of the record's create job.
    pub(crate) job: Uuid,
}

/// The name of the agent branch of number `number`.
pub(crate) fn branch_name(number: u128) -> String {
    format!("agents/branch-{number}")
}

/// The ID of the record of number `number`.
pub(crate) const fn sandbox_id(number: u128) -> Uuid {
    Uuid::from_u128(1000 + number)
}

/// The create operation of the record of number `number`.
pub(crate) const fn operation_id(number: u128) -> Uuid {
    Uuid::from_u128(2000 + number)
}

/// The ID of the first interval of the record of number `number`.
pub(crate) const fn interval_id(number: u128) -> Uuid {
    Uuid::from_u128(4000 + number)
}

fn starter() -> SessionActor {
    SessionActor {
        id: Uuid::from_u128(1).into(),
        name: "Starter".into(),
    }
}

impl Fixture {
    /// Seed agent branch `number` of `project`, from `main`, with two sessions.
    pub(crate) fn branch(&self, project: ProjectId, number: u128) -> Branch {
        let branch = Branch {
            number,
            id: Uuid::from_u128(200 + number),
            project,
            sessions: [Uuid::from_u128(300 + number), Uuid::from_u128(400 + number)],
        };
        self.write(|queries| {
            assert!(queries.insert_agent_branch(&AgentBranch {
                id: branch.id,
                project_id: project,
                name: branch_name(number),
                start_branch: "main".into(),
                creator: starter(),
                created_at: base(),
            })?);
            for session in branch.sessions {
                queries.insert_agent_session(&SessionStart {
                    id: session,
                    project_id: project,
                    agent_branch_id: branch.id,
                    agent: SessionAgent::Claude,
                    starter: starter(),
                    created_at: base(),
                })?;
            }
            Ok(())
        });
        branch
    }

    /// Insert record `number` of `branch` at `at`, a first start with its create job.
    pub(crate) fn insert(&self, branch: Branch, number: u128, at: DateTime<Utc>) -> Sandbox {
        self.insert_start(branch, number, at, false)
    }

    /// Insert record `number` of `branch` at `at`, a start after a loss with its create job.
    pub(crate) fn insert_after_loss(
        &self,
        branch: Branch,
        number: u128,
        at: DateTime<Utc>,
    ) -> Sandbox {
        self.insert_start(branch, number, at, true)
    }

    /// Insert record `number` of `branch` at `at` with its create job; `restart` marks a start
    /// after a loss.
    fn insert_start(
        &self,
        branch: Branch,
        number: u128,
        at: DateTime<Utc>,
        restart: bool,
    ) -> Sandbox {
        let sandbox = Sandbox {
            number,
            id: sandbox_id(number),
            branch,
            job: Uuid::from_u128(3000 + number),
        };
        self.write(|queries| {
            assert!(queries.insert_agent_branch_sandbox(&NewBranchSandbox {
                id: sandbox.id,
                project_id: branch.project,
                agent_branch_id: branch.id,
                restart,
                trigger_session_id: branch.sessions[0],
                operation_id: operation_id(number),
                job_id: sandbox.job,
                interval_id: interval_id(number),
                at,
            })?);
            Ok(())
        });
        sandbox
    }

    /// Store the provider reference `sbx-{number}` and the setup step, as the create job does.
    pub(crate) fn set_up(&self, sandbox: Sandbox, setup: BranchSandboxSetup) {
        let reference = reference(sandbox.number);
        self.write(|queries| {
            assert!(queries.set_agent_sandbox_provider_ref(sandbox.id, sandbox.job, &reference)?);
            assert!(queries.set_agent_sandbox_setup(sandbox.id, sandbox.job, setup)?);
            Ok(())
        });
    }

    /// Make the record run, as its create job does at its end.
    pub(crate) fn make_running(&self, sandbox: Sandbox) {
        self.set_up(sandbox, BranchSandboxSetup::Done);
        self.write(|queries| {
            assert!(queries.finish_agent_sandbox_job(sandbox.id, sandbox.job)?);
            Ok(())
        });
    }

    /// Pause the record at `at` with the pause job `job`.
    pub(crate) fn pause(&self, sandbox: Sandbox, at: DateTime<Utc>, job: Uuid) {
        self.write(|queries| {
            assert!(queries.pause_agent_branch_sandbox(sandbox.id, at, job)?);
            Ok(())
        });
    }

    /// Clear the pending job of the record, as the job does when it finishes.
    pub(crate) fn finish(&self, sandbox: Sandbox, job: Uuid) {
        self.write(|queries| {
            assert!(queries.finish_agent_sandbox_job(sandbox.id, job)?);
            Ok(())
        });
    }

    /// Resume the paused record at `at` with the job `job`, for a message of its second session.
    pub(crate) fn resume(&self, sandbox: Sandbox, at: DateTime<Utc>, job: Uuid) {
        self.write(|queries| {
            assert!(queries.resume_agent_branch_sandbox(&SandboxResume {
                id: sandbox.id,
                trigger_session_id: sandbox.branch.sessions[1],
                job_id: job,
                interval_id: Uuid::from_u128(5000 + sandbox.number),
                at,
            })?);
            Ok(())
        });
    }

    /// Claim every due job for a replica that stops before its claim ends at `ended`.
    pub(crate) fn claim_for_a_lost_replica(&self, ended: DateTime<Utc>) {
        let claimed = ended - TimeDelta::seconds(60);
        self.write(|queries| queries.claim_agent_sandbox_jobs(claimed, ended, 100));
    }

    /// Record a renewal of the record's provider timeout at `at`.
    pub(crate) fn renewed(&self, sandbox: Sandbox, at: DateTime<Utc>) {
        self.write(|queries| {
            assert!(queries.record_agent_sandbox_renewal(sandbox.id, at, Uuid::now_v7())?);
            Ok(())
        });
    }

    /// Record a reader of the record's branch at `at`.
    pub(crate) fn read_by_a_reader(&self, sandbox: Sandbox, at: DateTime<Utc>) {
        self.write(|queries| {
            assert!(queries.record_agent_sandbox_reader(sandbox.branch.id, at)?);
            Ok(())
        });
    }
}
