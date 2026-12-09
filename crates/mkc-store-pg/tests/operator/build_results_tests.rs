//! The builds that ended in a window, counted by their terminal state.
//!
//! The scenario sets each terminal state with SQL, because a published or timed-out
//! build needs a sandbox attempt and an ingest that no store call stands in for.

use diesel::connection::SimpleConnection;
use diesel::{Connection, PgConnection};
use mkc_store_interface::operator_counts::BuildResults;
use mkc_store_interface::publication::PublicationState;
use mkc_store_interface::store::Callback;
use uuid::Uuid;

use super::records::{build, publication};
use super::support::{database, project, repository, time, workspace};

/// The ready publication that each published build names.
const PUBLICATION: Uuid = Uuid::from_u128(1_000);

/// Each build: its ID, the SQL of its terminal state and the second it ended.
const ENDINGS: [(u128, &str, Option<i64>); 9] = [
    (
        1,
        "state = 'published', publication_id = '{publication}'",
        Some(100),
    ),
    (2, "state = 'failed', failure_cause = 'exit'", Some(150)),
    (
        3,
        "state = 'timed-out', failure_cause = 'deadline'",
        Some(199),
    ),
    (4, "state = 'cancelled'", Some(150)),
    (5, "state = 'superseded'", Some(150)),
    (6, "state = 'superseded'", Some(120)),
    (7, "state = 'failed', failure_cause = 'exit'", Some(99)),
    (
        8,
        "state = 'published', publication_id = '{publication}'",
        Some(200),
    ),
    (9, "", None),
];

#[test]
fn build_results_count_the_builds_that_ended_in_the_window_by_state() {
    let Some((schema, store)) = database() else {
        return;
    };
    store
        .transaction(&mut Callback(&mut |q| {
            let team = workspace(q, "Team", "team", 1)?;
            let project = project(q, team.id, "busy")?;
            let repository = repository(q)?;
            q.insert_publication(&publication(project, 1_000, 2, PublicationState::Ready))?;
            for (id, _, _) in ENDINGS {
                q.schedule_build(&build(project, repository, id, &format!("b{id}"), 3))?;
            }
            Ok(())
        }))
        .unwrap();
    let mut connection = PgConnection::establish(schema.scoped_url()).unwrap();
    for (id, state, seconds) in ENDINGS {
        let Some(seconds) = seconds else { continue };
        let state = state.replace("{publication}", &PUBLICATION.to_string());
        connection
            .batch_execute(&format!(
                "UPDATE builds SET {state}, finished_at = '{}', log_complete = true \
                 WHERE id = '{}'",
                time(seconds).to_rfc3339(),
                Uuid::from_u128(id)
            ))
            .unwrap();
    }
    let mut results = None;
    store
        .read(&mut Callback(&mut |q| {
            results = Some(q.operator_build_results(time(100), time(200))?);
            Ok(())
        }))
        .unwrap();
    assert_eq!(
        results,
        Some(BuildResults {
            published: 1,
            failed: 1,
            timed_out: 1,
            cancelled: 1,
            superseded: 2,
        })
    );
}
