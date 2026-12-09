//! The stored daily counts: one row for each day, newest first.

use mkc_store_interface::operator_counts::{DailyCounts, PlanCounts};
use mkc_store_interface::organization::SeatCounts;

use super::support::{run, time};

/// The counts of `day` whose every count starts at `base`.
fn counts(day: &str, base: i64) -> DailyCounts {
    DailyCounts {
        day: day.parse().unwrap(),
        users: base,
        sign_ups: base + 1,
        builds: base + 2,
        active_30_days: base + 3,
        active_90_days: base + 4,
        workspaces: PlanCounts {
            free: base + 5,
            team: base + 6,
        },
        projects: base + 7,
        publications: base + 8,
        stored_bytes: base + 9,
        subscriptions: base + 10,
        seats: SeatCounts {
            editors: base + 11,
            collaborators: base + 12,
        },
        counted_at: time(base),
    }
}

#[test]
fn the_history_reads_the_newest_days_first_and_a_second_store_replaces_a_day() {
    run(&mut |q| {
        q.save_operator_daily_counts(&counts("2026-12-09", 100))?;
        q.save_operator_daily_counts(&counts("2026-12-07", 1))?;
        q.save_operator_daily_counts(&counts("2026-12-08", 50))?;
        q.save_operator_daily_counts(&counts("2026-12-09", 200))?;
        assert_eq!(
            q.operator_daily_counts(2)?,
            [counts("2026-12-09", 200), counts("2026-12-08", 50)]
        );
        Ok(())
    });
}
