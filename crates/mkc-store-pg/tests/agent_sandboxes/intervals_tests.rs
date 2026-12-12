//! The meter's due intervals, their lock and their charge marks.

use diesel::prelude::*;
use mkc_db::schema::agent_sandboxes::agent_sandbox_intervals;
use mkc_store_interface::agent_sandbox_intervals::SandboxInterval;
use mkc_store_interface::agent_sandboxes::SandboxEndCause;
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
                timeout_end: time(910),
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

#[test]
fn an_open_interval_has_time_to_charge_only_up_to_its_provider_timeout_end() {
    let db = database();
    db.write(|queries| {
        assert!(queries.insert_agent_branch_sandbox(&new_sandbox(1, branch(1), time(0)))?);
        assert!(queries.insert_agent_branch_sandbox(&new_sandbox(2, branch(2), time(0)))?);
        assert!(queries.record_agent_sandbox_renewal(id(1002), time(300), id(4102))?);
        assert!(queries.move_agent_sandbox_interval_charge(id(4001), time(899))?);
        assert!(queries.move_agent_sandbox_interval_charge(id(4002), time(1199))?);
        Ok(())
    });
    db.write(|queries| {
        assert_eq!(
            due(queries, 5000, 10),
            [id(4001), id(4002)],
            "a second before each end"
        );
        assert!(queries.move_agent_sandbox_interval_charge(id(4001), time(900))?);
        assert!(queries.move_agent_sandbox_interval_charge(id(4002), millis(1_199_500))?);
        assert_eq!(
            due(queries, 5000, 10),
            Vec::<Uuid>::new(),
            "less than a second before each end"
        );
        let ends = [4001, 4002].map(|number| {
            let interval = queries.lock_agent_sandbox_interval(id(number)).unwrap();
            interval.map(|interval| interval.timeout_end)
        });
        assert_eq!(ends, [Some(time(900)), Some(time(1200))]);
        Ok(())
    });
}

#[test]
fn a_pause_or_an_end_closes_the_interval_no_later_than_its_provider_timeout_end() {
    let db = database();
    db.write(|queries| {
        for number in 1..=3 {
            let record = new_sandbox(number, branch(number), time(0));
            assert!(queries.insert_agent_branch_sandbox(&record)?);
        }
        assert!(queries.record_agent_sandbox_renewal(id(1002), time(600), id(4102))?);
        assert!(queries.pause_agent_branch_sandbox(id(1001), time(2000), id(3101))?);
        let lost = SandboxEndCause::Lost;
        assert!(queries.end_agent_branch_sandbox(id(1002), time(2000), lost, id(3102))?);
        assert!(queries.pause_agent_branch_sandbox(id(1003), time(500), id(3103))?);
        let ends = [4001, 4002, 4003].map(|number| {
            let interval = queries.lock_agent_sandbox_interval(id(number)).unwrap();
            interval.and_then(|interval| interval.ended_at)
        });
        assert_eq!(ends, [Some(time(900)), Some(time(1500)), Some(time(500))]);
        Ok(())
    });
}
