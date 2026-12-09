//! The workspaces and the direct grants of one account, and its active sessions.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{GrantId, UserId};
use mkc_domain::values::Role;
use mkc_store_interface::error::Result;
use mkc_store_interface::grant::Grant;
use mkc_store_interface::operator::{UserGrant, UserWorkspace};
use mkc_store_interface::session::Session;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use super::support::{invitation, member, project, run, summary, time, user, workspace};

#[test]
fn an_account_lists_its_accepted_workspaces_and_its_grants_with_their_workspaces() {
    run(&mut |q| {
        let person = user(q, 1, "person@example.com", 1)?;
        let other = user(q, 2, "other@example.com", 1)?;
        let owned = workspace(q, "Owned", "owned", 1)?;
        let reviewed = workspace(q, "Reviewed", "reviewed", 2)?;
        let invited = workspace(q, "Invited", "invited", 3)?;
        let granting = workspace(q, "Granting", "granting", 4)?;
        member(q, reviewed.id, person, Role::Reviewer)?;
        member(q, owned.id, person, Role::Owner)?;
        member(q, owned.id, other, Role::Member)?;
        invitation(q, invited.id, "person@example.com")?;
        let granted = project(q, granting.id, "granted")?;
        let elsewhere = project(q, granting.id, "elsewhere")?;
        let grant = GrantId(Uuid::from_u128(9));
        for (id, project_id, user_id, role) in [
            (grant, granted, person, Role::Reviewer),
            (GrantId(Uuid::from_u128(10)), elsewhere, other, Role::Admin),
        ] {
            q.insert_grant(&Grant {
                id,
                project_id,
                user_id,
                role,
                version: 1,
            })?;
        }
        assert_eq!(
            q.operator_user_workspaces(person)?,
            [
                UserWorkspace {
                    workspace: summary(&owned),
                    role: Role::Owner,
                },
                UserWorkspace {
                    workspace: summary(&reviewed),
                    role: Role::Reviewer,
                },
            ]
        );
        assert_eq!(
            q.operator_user_grants(person)?,
            [UserGrant {
                id: grant,
                project: granted,
                project_name: "granted".into(),
                workspace: summary(&granting),
                role: Role::Reviewer,
            }]
        );
        Ok(())
    });
}

#[test]
fn active_sessions_need_a_later_deadline_and_activity_after_the_idle_cutoff() {
    run(&mut |q| {
        let person = user(q, 1, "person@example.com", 1)?;
        let other = user(q, 2, "other@example.com", 1)?;
        let now = time(1_000);
        let seen_after = time(400);
        for (token, user_id, expires_at, last_seen_at) in [
            (1, person, time(1_001), time(401)),
            (2, person, now, time(900)),
            (3, person, time(2_000), seen_after),
            (4, other, time(2_000), time(900)),
        ] {
            session(q, token, user_id, expires_at, last_seen_at)?;
        }
        assert_eq!(q.active_sessions(person, now, seen_after)?, 1);
        Ok(())
    });
}

fn session(
    q: &mut dyn Queries,
    token: u8,
    user_id: UserId,
    expires_at: DateTime<Utc>,
    last_seen_at: DateTime<Utc>,
) -> Result<()> {
    q.insert_session(&Session {
        token_hash: format!("{token:064x}"),
        user_id,
        csrf_token: "csrf".into(),
        created_at: time(0),
        expires_at,
        last_seen_at,
    })
}
