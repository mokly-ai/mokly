//! A search keeps the rows that contain it, ignoring case, with `%` and `_` taken literally.
//! A search that holds a NUL character matches no row and runs no statement.

use mkc_domain::ids::{OrganizationId, UserId};
use mkc_store_interface::operator::{OperatorUser, OperatorWorkspace};

use super::support::{run, user, workspace};

#[test]
fn user_search_is_a_case_insensitive_email_substring_with_literal_wildcards() {
    run(&mut |q| {
        let underscore = user(q, 1, "a_b@example.com", 1)?;
        user(q, 2, "axb@example.com", 2)?;
        let percent = user(q, 3, "50%off@example.com", 3)?;
        user(q, 4, "500ff@example.com", 4)?;
        assert_eq!(ids(&q.operator_users(Some("A_B"), None, 10)?), [underscore]);
        assert_eq!(ids(&q.operator_users(Some("0%O"), None, 10)?), [percent]);
        assert!(q.operator_users(Some("nobody"), None, 10)?.is_empty());
        assert_eq!(
            q.operator_users(Some("a\0b"), None, 10).ok(),
            Some(Vec::new())
        );
        Ok(())
    });
}

#[test]
fn workspace_search_matches_the_slug_or_the_name_and_pages_within_the_matches() {
    run(&mut |q| {
        let named = workspace(q, "Northwind Labs", "acme", 1)?;
        let addressed = workspace(q, "Harbour", "north-design", 2)?;
        workspace(q, "Fieldnotes", "fieldnotes", 3)?;
        let first = q.operator_workspaces(Some("NORTH"), None, 1)?;
        assert_eq!(workspace_ids(&first), [addressed.id]);
        assert_eq!(
            workspace_ids(&q.operator_workspaces(Some("NORTH"), Some(&first[0].key()), 5)?),
            [named.id]
        );
        assert_eq!(
            workspace_ids(&q.operator_workspaces(Some("wind lab"), None, 5)?),
            [named.id]
        );
        assert_eq!(
            q.operator_workspaces(Some("north\0"), None, 5).ok(),
            Some(Vec::new())
        );
        Ok(())
    });
}

fn ids(rows: &[OperatorUser]) -> Vec<UserId> {
    rows.iter().map(|row| row.id).collect()
}

fn workspace_ids(rows: &[OperatorWorkspace]) -> Vec<OrganizationId> {
    rows.iter().map(|row| row.workspace.id).collect()
}
