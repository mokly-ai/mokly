//! Each write of a session's activity records the account's last-active UTC day.

use chrono::{DateTime, Duration, NaiveDate, Utc};
use mkc_domain::ids::UserId;
use uuid::Uuid;

use super::records::{session, token};
use super::support::{run, user};

fn at(value: &str) -> DateTime<Utc> {
    value.parse().unwrap()
}

fn day(value: &str) -> Option<NaiveDate> {
    Some(value.parse().unwrap())
}

#[test]
fn session_activity_records_its_utc_day_and_never_moves_it_back() {
    run(&mut |q| {
        let person = user(q, 1, "person@example.com", 1)?;
        let late = user(q, 2, "late@example.com", 2)?;
        let idle = user(q, 3, "idle@example.com", 3)?;
        let expires = at("2026-12-31T00:00:00Z");
        assert_eq!(q.operator_last_active_on(person)?, None);

        session(q, 1, person, expires, at("2026-12-09T23:50:00Z"))?;
        session(q, 2, late, expires, at("2026-12-09T23:59:59.999999Z"))?;
        assert_eq!(q.operator_last_active_on(person)?, day("2026-12-09"));
        assert_eq!(q.operator_last_active_on(late)?, day("2026-12-09"));

        let midnight = at("2026-12-10T00:00:00Z");
        q.touch(&token(1), midnight, midnight - Duration::minutes(5))?;
        assert_eq!(q.operator_last_active_on(person)?, day("2026-12-10"));

        session(q, 3, person, expires, at("2026-12-09T12:00:00Z"))?;
        assert_eq!(q.operator_last_active_on(person)?, day("2026-12-10"));

        let rows = q.operator_users(None, None, 10)?;
        assert_eq!(
            rows.iter()
                .map(|row| (row.id, row.last_active_on))
                .collect::<Vec<_>>(),
            [
                (idle, None),
                (late, day("2026-12-09")),
                (person, day("2026-12-10")),
            ]
        );
        assert_eq!(q.operator_last_active_on(UserId(Uuid::from_u128(9)))?, None);
        Ok(())
    });
}
