//! Activity notices from turn and message writes, through the session notice relay.

use diesel::PgConnection;
use mkc_domain::ids::ProjectId;
use mkc_store_interface::agent_session_messages::UnconsumedMessages;
use mkc_store_interface::agent_turns::{NewAgentTurn, TurnStopCause};
use mkc_store_interface::error::Result;
use mkc_store_interface::store::{Callback, Decision, Queries, Store, Transaction};
use uuid::Uuid;

use super::notice_cases::{Case, agent_session_notice, record_case, time};

pub(super) fn record_activity_cases(
    store: &dyn Store,
    connection: &mut PgConnection,
    project: ProjectId,
    (record, session): (Uuid, Uuid),
    cases: &mut Vec<Case>,
) {
    let cap = Uuid::now_v7();
    let credits = Uuid::now_v7();
    let late = Uuid::now_v7();
    store
        .transaction(&mut Callback(&mut |queries| {
            for id in [cap, credits, late] {
                queries.insert_agent_turn(&NewAgentTurn {
                    id,
                    session_id: session,
                    sandbox_id: record,
                    model: Default::default(),
                    effort: Default::default(),
                    stop_cause: None,
                    login_id: "fixture-login".into(),
                    token_digest: id.to_string(),
                    started_at: time(8),
                    expires_at: time(20),
                    github_grant_id: None,
                })?;
            }
            Ok(())
        }))
        .unwrap();
    record_case(connection, project, "turn rows inserted", vec![], cases);

    for (id, cause, name) in [
        (cap, TurnStopCause::TimeLimit, "cap stop"),
        (credits, TurnStopCause::Credits, "credits stop"),
    ] {
        store
            .transaction(&mut Callback(&mut |queries| {
                assert!(queries.set_agent_turn_stop_cause(id, cause)?);
                Ok(())
            }))
            .unwrap();
        record_case(
            connection,
            project,
            name,
            vec![agent_session_notice(session, 2)],
            cases,
        );
    }

    let mut rejected = RollbackDrop(session);
    store.transaction(&mut rejected).unwrap();
    record_case(
        connection,
        project,
        "rolled-back message drop",
        vec![],
        cases,
    );

    let mut message = Uuid::nil();
    store
        .transaction(&mut Callback(&mut |queries| {
            let waiting = queries.waiting_agent_session_messages(session)?;
            assert_eq!(waiting.len(), 1);
            message = waiting[0].id;
            assert_eq!(
                queries.assign_agent_session_messages(session, &[message], late)?,
                1
            );
            Ok(())
        }))
        .unwrap();
    record_case(connection, project, "message assigned", vec![], cases);

    store
        .transaction(&mut Callback(&mut |queries| {
            assert_eq!(
                queries.settle_agent_turn_messages(
                    session,
                    late,
                    UnconsumedMessages::Refused(message),
                    time(9)
                )?,
                1
            );
            Ok(())
        }))
        .unwrap();
    record_case(
        connection,
        project,
        "message waits again",
        vec![agent_session_notice(session, 2)],
        cases,
    );

    store
        .transaction(&mut Callback(&mut |queries| {
            assert_eq!(
                queries.drop_waiting_agent_session_messages(session, time(9))?,
                1
            );
            Ok(())
        }))
        .unwrap();
    record_case(
        connection,
        project,
        "waiting message dropped",
        vec![agent_session_notice(session, 2)],
        cases,
    );
}

struct RollbackDrop(Uuid);

impl Transaction for RollbackDrop {
    fn run(&mut self, queries: &mut dyn Queries) -> Result<Decision> {
        assert_eq!(
            queries.drop_waiting_agent_session_messages(self.0, time(9))?,
            1
        );
        Ok(Decision::Rollback)
    }
}
