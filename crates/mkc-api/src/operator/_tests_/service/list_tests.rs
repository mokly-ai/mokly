//! A list page reads one row more than its limit and points past its last row.

#![allow(clippy::unwrap_used)]

use chrono::{DateTime, Utc};
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::Plan;
use mkc_store_interface::operator::{
    CreationKey, OperatorReadsMock, OperatorUser, OperatorWorkspace, WorkspaceSummary,
};
use serde_json::{json, to_value};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::operator::input::ListQuery;
use crate::operator::service::OperatorApi;
use crate::viewer::cursor::{self, Key, Scope};

use super::support::service;

fn day(day: u128) -> DateTime<Utc> {
    format!("2026-09-0{day}T10:00:00Z").parse().unwrap()
}

fn user(id: u128) -> OperatorUser {
    OperatorUser {
        id: UserId(Uuid::from_u128(id)),
        email: format!("user-{id}@example.com"),
        github_login: (id == 3).then(|| "octo-three".into()),
        workspaces: 2,
        created_at: day(id),
        last_active_on: (id == 3).then(|| "2026-12-08".parse().unwrap()),
    }
}

fn second_key() -> CreationKey {
    user(2).key()
}

fn workspace(id: u128) -> OperatorWorkspace {
    OperatorWorkspace {
        workspace: WorkspaceSummary {
            id: OrganizationId(Uuid::from_u128(id)),
            name: format!("Workspace {id}"),
            slug: format!("workspace-{id}").parse().unwrap(),
            plan: Plan::Team,
        },
        members: 3,
        projects: 4,
        created_at: day(id),
    }
}

#[test]
fn user_pages_point_past_their_last_row_until_the_last_page() {
    let service = service(Unimock::new((
        OperatorReadsMock::operator_users
            .some_call(matching!((Some("sam"), None, 3)))
            .returns(Ok(vec![user(3), user(2), user(1)])),
        OperatorReadsMock::operator_users
            .some_call(matching!((Some("sam"), Some(after), 3) if **after == second_key()))
            .returns(Ok(vec![user(1)])),
    )));
    let mut query = ListQuery {
        search: Some("sam".into()),
        after: None,
        limit: 2,
    };
    let first = service.users(&query).unwrap();
    assert_eq!(
        to_value(&first.items).unwrap(),
        json!([
            {
                "id": "00000000-0000-0000-0000-000000000003",
                "email": "user-3@example.com",
                "githubLogin": "octo-three",
                "createdAt": "2026-09-03T10:00:00Z",
                "lastActiveOn": "2026-12-08",
                "workspaceCount": 2,
            },
            {
                "id": "00000000-0000-0000-0000-000000000002",
                "email": "user-2@example.com",
                "githubLogin": null,
                "createdAt": "2026-09-02T10:00:00Z",
                "lastActiveOn": null,
                "workspaceCount": 2,
            },
        ])
    );
    let next = first.next_cursor.unwrap();
    assert_eq!(
        cursor::decode(&next, &Scope::OperatorUsers(Some("sam".into()))).ok(),
        Some(Key::Operator(second_key()))
    );
    query.after = Some(second_key());
    let last = service.users(&query).unwrap();
    assert_eq!(
        last.items.iter().map(|row| row.id).collect::<Vec<_>>(),
        [UserId(Uuid::from_u128(1))]
    );
    assert_eq!(last.next_cursor, None);
}

#[test]
fn workspace_pages_point_past_their_last_row_in_their_own_scope() {
    let service = service(Unimock::new(
        OperatorReadsMock::operator_workspaces
            .some_call(matching!((None, None, 2)))
            .returns(Ok(vec![workspace(2), workspace(1)])),
    ));
    let page = service
        .workspaces(&ListQuery {
            search: None,
            after: None,
            limit: 1,
        })
        .unwrap();
    assert_eq!(
        to_value(&page.items).unwrap(),
        json!([{
            "id": "00000000-0000-0000-0000-000000000002",
            "name": "Workspace 2",
            "slug": "workspace-2",
            "plan": "team",
            "memberCount": 3,
            "projectCount": 4,
            "createdAt": "2026-09-02T10:00:00Z",
        }])
    );
    assert_eq!(
        cursor::decode(&page.next_cursor.unwrap(), &Scope::OperatorWorkspaces(None)).ok(),
        Some(Key::Operator(workspace(2).key()))
    );
}
