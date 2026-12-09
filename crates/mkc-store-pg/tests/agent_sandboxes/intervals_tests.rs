//! The meter's due intervals, their lock and their charge marks.

use diesel::prelude::*;
use mkc_db::schema::agent_sandboxes::agent_sandbox_intervals;
use mkc_store_interface::agent_sandbox_intervals::SandboxInterval;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use super::support::{OTHER_WORKSPACE, branch, database, millis, new_sandbox, time};

fn id(number: u128) -> Uuid {
    Uuid::from_u128(number)
}

fn due(queries: &mut dyn Queries, now: i64, limit: i64) -> Vec<Uuid> {
    queries
        .due_agent_sandbox_intervals(time(now), limit)
        .unwrap()
        .into_iter()
        .map(|interval| interval.id)
        .collect()
}

#[test]
fn the_meter_reads_due_intervals_and_moves_their_charge_marks_forward_to_their_end() {
    let db = database();
    db.write(|queries| {
        assert!(queries.insert_agent_branch_sandbox(&new_sandbox(1, branch(1), time(0)))?);
        assert!(queries.insert_agent_branch_sandbox(&new_sandbox(7, branch(7), time(10)))?);
        assert!(queries.insert_agent_branch_sandbox(&new_sandbox(2, branch(2), time(20)))?);
        assert!(queries.pause_agent_branch_sandbox(id(1002), millis(25_500), id(3102))?);
        Ok(())
    });
    let mut observer = db.connection();
    db.write(|queries| {
        assert_eq!(due(queries, 30, 10), [id(4001), id(4007), id(4002)]);
        assert_eq!(due(queries, 30, 1), [id(4001)]);
        assert!(queries.move_agent_sandbox_interval_charge(id(4001), time(30))?);
        assert!(
            !queries.move_agent_sandbox_interval_charge(id(4001), time(30))?,
            "same mark"
        );
        assert!(
            !queries.move_agent_sandbox_interval_charge(id(4001), time(29))?,
            "back"
        );
        assert_eq!(
            due(queries, 30, 10),
            [id(4007), id(4002)],
            "less than a second"
        );
        assert_eq!(due(queries, 31, 10), [id(4007), id(4002), id(4001)]);
        assert!(
            !queries.move_agent_sandbox_interval_charge(id(4002), time(26))?,
            "past the end"
        );
        assert!(queries.move_agent_sandbox_interval_charge(id(4002), millis(25_500))?);
        assert_eq!(
            due(queries, 31, 10),
            [id(4007), id(4001)],
            "charged to its end"
        );

        assert_eq!(
            queries.lock_agent_sandbox_interval(id(4007))?,
            Some(SandboxInterval {
                id: id(4007),
                sandbox_id: id(1007),
                workspace: OTHER_WORKSPACE,
                agent_branch_id: branch(7).id,
                started_at: time(10),
                ended_at: None,
                charged_until: time(10),
            })
        );
        let unlocked = agent_sandbox_intervals::table
            .find(id(4007))
            .select(agent_sandbox_intervals::id)
            .for_update()
            .skip_locked()
            .first::<Uuid>(&mut observer)
            .optional()
            .unwrap();
        assert_eq!(unlocked, None, "another connection can lock the interval");
        assert_eq!(queries.lock_agent_sandbox_interval(id(4999))?, None);
        Ok(())
    });
}
