//! The totals at a time, the sign-ups of a window and the accounts active since a day.

use chrono::{DateTime, Duration, Utc};
use mkc_domain::values::{Plan, SeatKind};
use mkc_store_interface::billing_state::SubscriptionStatus;
use mkc_store_interface::operator_counts::{OperatorTotals, PlanCounts};
use mkc_store_interface::organization::SeatCounts;
use mkc_store_interface::publication::PublicationState;

use super::records::{blob, publication, session, subscription};
use super::support::{project, run, time, user, workspace, workspace_on};

fn at(value: &str) -> DateTime<Utc> {
    value.parse().unwrap()
}

#[test]
fn totals_count_the_records_that_exist_before_the_time() {
    run(&mut |q| {
        for (id, seconds) in [(1, 10), (2, 20), (3, 30)] {
            user(q, id, &format!("user-{id}@example.com"), seconds)?;
        }
        let free = workspace(q, "Free", "free-one", 1)?;
        let team = workspace_on(q, Plan::Team, "Team", "team-one", 2)?;
        let late = workspace_on(q, Plan::Team, "Late", "late-one", 40)?;
        let published = project(q, team.id, "published")?;
        project(q, free.id, "quiet")?;
        project(q, late.id, "late")?;
        for (id, seconds, state) in [
            (1, 5, PublicationState::Ready),
            (2, 6, PublicationState::Failed),
            (3, 7, PublicationState::Expired),
            (4, 35, PublicationState::Ready),
        ] {
            q.insert_publication(&publication(published, id, seconds, state))?;
        }
        subscription(
            q,
            team.id,
            SubscriptionStatus::Active,
            &[(SeatKind::Editor, 3), (SeatKind::Collaborator, 2)],
        )?;
        subscription(
            q,
            free.id,
            SubscriptionStatus::Canceled,
            &[(SeatKind::Editor, 4)],
        )?;
        for bytes in [&[1_u8; 100][..], &[2; 200]] {
            let key = blob(q, published, bytes)?;
            assert!(q.mark_blob_stored(&key)?);
        }
        blob(q, published, &[3; 400])?;

        assert_eq!(
            q.operator_totals(time(30))?,
            OperatorTotals {
                users: 2,
                workspaces: PlanCounts { free: 1, team: 1 },
                projects: 3,
                publications: 1,
                stored_bytes: 0,
                subscriptions: 1,
                seats: SeatCounts {
                    editors: 3,
                    collaborators: 2,
                },
            }
        );
        let tomorrow = Utc::now() + Duration::days(1);
        assert_eq!(q.operator_totals(tomorrow)?.stored_bytes, 300);
        Ok(())
    });
}

#[test]
fn sign_ups_count_the_accounts_created_from_the_start_and_before_the_end() {
    run(&mut |q| {
        for (id, seconds) in [(1, 99), (2, 100), (3, 150), (4, 200)] {
            user(q, id, &format!("user-{id}@example.com"), seconds)?;
        }
        assert_eq!(q.operator_sign_ups(time(100), time(200))?, 2);
        Ok(())
    });
}

#[test]
fn active_accounts_are_those_last_active_on_or_after_the_day() {
    run(&mut |q| {
        let recent = user(q, 1, "recent@example.com", 1)?;
        let older = user(q, 2, "older@example.com", 2)?;
        user(q, 3, "never@example.com", 3)?;
        let expires = at("2026-12-31T00:00:00Z");
        session(q, 1, recent, expires, at("2026-12-01T00:00:00Z"))?;
        session(q, 2, older, expires, at("2026-11-30T23:59:59Z"))?;
        assert_eq!(
            q.operator_active_accounts("2026-12-01".parse().unwrap())?,
            1
        );
        assert_eq!(
            q.operator_active_accounts("2026-11-30".parse().unwrap())?,
            2
        );
        Ok(())
    });
}
