//! The sandbox records, turns and spent minutes of the fixture's workspace, written as the
//! sandbox worker, the runner and the meter write them.

use chrono::{DateTime, Duration, Utc};
use diesel::{QueryDsl, RunQueryDsl};
use mkc_billing::entitlements::DatabaseEntitlements;
use mkc_db::schema::agent_sandboxes::agent_branch_sandboxes;
use mkc_store_interface::agent_sandboxes::{
    BranchSandbox, BranchSandboxSetup, BranchSandboxState, NewBranchSandbox, SandboxEndCause,
};
use mkc_store_interface::agent_turns::NewAgentTurn;
use mkc_store_interface::error::Result;
use mkc_store_interface::store::{Callback, Queries};
use serde_json::Value;
use uuid::Uuid;

use super::seed::WORKSPACE;
use super::support::{Fixture, NOW, PROJECT, Reader, branch, get};

/// The fixed time of the fixture API's clock.
pub(super) fn now() -> DateTime<Utc> {
    NOW.parse().unwrap()
}

/// The UUID of a response's ID field.
pub(super) fn id(value: &Value) -> Uuid {
    value.as_str().unwrap().parse().unwrap()
}

impl Fixture {
    /// Run `work` in one store transaction.
    fn write(&self, mut work: impl FnMut(&mut dyn Queries) -> Result<()>) {
        self.store
            .transaction(&mut Callback(&mut |queries| work(queries)))
            .unwrap();
    }

    /// The branch's sandbox record that has not ended.
    pub(super) fn sandbox(&self, branch: Uuid) -> Option<BranchSandbox> {
        let mut record = None;
        self.write(|queries| {
            record = queries.lock_agent_branch_sandbox(branch)?;
            Ok(())
        });
        record
    }

    /// The sandbox state of the branch of each start answer in `starts`, from the branch read.
    pub(super) async fn sandbox_states(&self, starts: &[&Value]) -> Vec<Value> {
        let mut states = Vec::new();
        for start in starts {
            let path = branch(PROJECT, &start["branch"]["id"]);
            let read = self.response(get(Some(Reader::Owner), &path), 200).await;
            states.push(read["sandbox"]["state"].clone());
        }
        states
    }

    /// The number of the stored sandbox records, ended ones included.
    pub(super) fn sandbox_records(&self) -> i64 {
        agent_branch_sandboxes::table
            .count()
            .get_result(&mut self.connection())
            .unwrap()
    }

    /// Finish each sandbox start as the worker does once the provider work is done and the
    /// link is online, so that each starting sandbox runs. Other jobs stay unclaimed.
    pub(super) fn finish_sandbox_starts(&self) {
        self.write(|queries| {
            let until = now() + Duration::minutes(5);
            for record in queries.claim_agent_sandbox_jobs(now(), until, 50)? {
                let job = record.job.unwrap().id;
                if record.state == BranchSandboxState::Starting {
                    let done = BranchSandboxSetup::Done;
                    assert!(queries.set_agent_sandbox_setup(record.id, job, done)?);
                    assert!(queries.finish_agent_sandbox_job(record.id, job)?);
                } else {
                    assert!(queries.release_agent_sandbox_job(record.id, job)?);
                }
            }
            Ok(())
        });
    }

    /// Discard the session's waiting message so it no longer keeps the sandbox busy.
    pub(super) fn discard_waiting_message(&self, session: &Value) {
        self.write(|queries| {
            assert_eq!(
                queries.drop_waiting_agent_session_messages(id(&session["id"]), now())?,
                1
            );
            Ok(())
        });
    }

    /// Pause the branch's sandbox as the idle pass of the worker does.
    pub(super) fn pause_sandbox(&self, branch: Uuid) {
        let record = self.sandbox(branch).unwrap();
        self.write(|queries| {
            assert!(queries.pause_agent_branch_sandbox(record.id, now(), Uuid::now_v7())?);
            Ok(())
        });
    }

    /// End the branch's sandbox as lost, as the lost pass of the worker does.
    pub(super) fn lose_sandbox(&self, branch: Uuid) {
        let record = self.sandbox(branch).unwrap();
        self.write(|queries| {
            let cause = SandboxEndCause::Lost;
            let job = Uuid::now_v7();
            assert!(queries.end_agent_branch_sandbox(record.id, now(), cause, job)?);
            queries.append_agent_sandbox_events(branch, now(), cause)?;
            Ok(())
        });
    }

    /// Record a reader of the branch at `at`, as a reader report at that time does.
    pub(super) fn read_branch_at(&self, branch: Uuid, at: DateTime<Utc>) {
        self.write(|queries| {
            assert!(queries.record_agent_sandbox_reader(branch, at)?);
            Ok(())
        });
    }

    /// Start a turn of the session that runs past the fixture's clock.
    pub(super) fn run_turn(&self, session: &Value) {
        let sandbox = self.sandbox(id(&session["agentBranchId"])).unwrap().id;
        let session = id(&session["id"]);
        let turn = Uuid::now_v7();
        self.write(|queries| {
            queries.insert_agent_turn(&NewAgentTurn {
                id: turn,
                session_id: session,
                sandbox_id: sandbox,
                model: Default::default(),
                effort: Default::default(),
                stop_cause: None,
                login_id: "login".into(),
                token_digest: format!("turn-digest-{turn}"),
                started_at: now(),
                expires_at: now() + Duration::hours(1),
                github_grant_id: None,
            })
        });
    }

    /// Charge the 300 sandbox minutes of the Free pool, as the meter does.
    pub(super) fn spend_free_minutes(&self) {
        self.write(|queries| {
            DatabaseEntitlements::default()
                .charge_sandbox_time(
                    queries,
                    Uuid::now_v7(),
                    WORKSPACE,
                    Uuid::now_v7(),
                    now() - Duration::minutes(300),
                    now(),
                )
                .unwrap();
            Ok(())
        });
    }
}

/// Add a sandbox record for a session whose tests insert turns through the store.
pub(crate) fn seed_sandbox(
    queries: &mut dyn Queries,
    branch: Uuid,
    session: Uuid,
    at: DateTime<Utc>,
) -> Result<()> {
    assert!(queries.insert_agent_branch_sandbox(&NewBranchSandbox {
        id: session,
        project_id: PROJECT,
        agent_branch_id: branch,
        restart: false,
        trigger_session_id: session,
        operation_id: Uuid::now_v7(),
        job_id: Uuid::now_v7(),
        interval_id: Uuid::now_v7(),
        at,
    })?);
    Ok(())
}
