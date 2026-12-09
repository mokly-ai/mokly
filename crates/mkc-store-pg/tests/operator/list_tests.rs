//! Newest-first account and workspace pages with their counts and keyset continuation.

use mkc_domain::ids::UserId;
use mkc_domain::values::Role;
use mkc_store_interface::integration::IntegrationSubject;
use mkc_store_interface::operator::{OperatorUser, OperatorWorkspace};

use super::support::{invitation, member, project, run, summary, time, user, workspace};

#[test]
fn user_pages_run_newest_first_and_continue_after_the_last_key() {
    run(&mut |q| {
        let oldest = user(q, 5, "oldest@example.com", 1)?;
        let tied_low = user(q, 6, "tied-low@example.com", 2)?;
        let tied_high = user(q, 7, "tied-high@example.com", 2)?;
        let newest = user(q, 4, "newest@example.com", 3)?;
        let first = q.operator_users(None, None, 2)?;
        assert_eq!(ids(&first), [newest, tied_high]);
        let rest = q.operator_users(None, Some(&first[1].key()), 2)?;
        assert_eq!(ids(&rest), [tied_low, oldest]);
        assert!(q.operator_users(None, Some(&rest[1].key()), 2)?.is_empty());
        Ok(())
    });
}

#[test]
fn user_rows_carry_the_github_login_and_the_accepted_workspace_count() {
    run(&mut |q| {
        let person = user(q, 1, "person@example.com", 1)?;
        let invited = user(q, 2, "invited@example.com", 2)?;
        q.save_integration(IntegrationSubject::User(person), "octo-person", time(3))?;
        let owned = workspace(q, "Owned", "owned", 1)?;
        let reviewed = workspace(q, "Reviewed", "reviewed", 2)?;
        member(q, owned.id, person, Role::Owner)?;
        member(q, reviewed.id, person, Role::Reviewer)?;
        invitation(q, owned.id, "invited@example.com")?;
        assert_eq!(
            q.operator_users(None, None, 10)?,
            [
                OperatorUser {
                    id: invited,
                    email: "invited@example.com".into(),
                    github_login: None,
                    workspaces: 0,
                    created_at: time(2),
                    last_active_on: None,
                },
                OperatorUser {
                    id: person,
                    email: "person@example.com".into(),
                    github_login: Some("octo-person".into()),
                    workspaces: 2,
                    created_at: time(1),
                    last_active_on: None,
                },
            ]
        );
        Ok(())
    });
}

#[test]
fn workspace_pages_count_accepted_members_and_projects_newest_first() {
    run(&mut |q| {
        let owner = user(q, 1, "owner@example.com", 1)?;
        let reviewer = user(q, 2, "reviewer@example.com", 1)?;
        let older = workspace(q, "Older", "older", 1)?;
        let newer = workspace(q, "Newer", "newer", 2)?;
        member(q, newer.id, owner, Role::Owner)?;
        member(q, newer.id, reviewer, Role::Reviewer)?;
        invitation(q, newer.id, "invited@example.com")?;
        project(q, newer.id, "first")?;
        project(q, newer.id, "second")?;
        member(q, older.id, owner, Role::Owner)?;
        let first = q.operator_workspaces(None, None, 1)?;
        assert_eq!(
            first,
            [OperatorWorkspace {
                workspace: summary(&newer),
                members: 2,
                projects: 2,
                created_at: time(2),
            }]
        );
        assert_eq!(
            q.operator_workspaces(None, Some(&first[0].key()), 1)?,
            [OperatorWorkspace {
                workspace: summary(&older),
                members: 1,
                projects: 0,
                created_at: time(1),
            }]
        );
        Ok(())
    });
}

fn ids(rows: &[OperatorUser]) -> Vec<UserId> {
    rows.iter().map(|row| row.id).collect()
}
