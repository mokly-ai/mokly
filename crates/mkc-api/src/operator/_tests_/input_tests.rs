//! An operator list takes `search`, `cursor` and `limit`; a detail read takes a UUID.
//! A blank search is no search, and any other search is kept as given.

#![allow(clippy::unwrap_used)]

use std::collections::HashMap;

use mkc_domain::ids::{OrganizationId, UserId};
use mkc_store_interface::operator::CreationKey;
use uuid::Uuid;

use crate::error::{ApiError, Result};
use crate::operation::Operation;
use crate::viewer::cursor::{self, Key, Scope};

use super::{ListQuery, Read};

fn key() -> CreationKey {
    CreationKey {
        created_at: "2026-09-02T10:00:00Z".parse().unwrap(),
        id: Uuid::from_u128(5),
    }
}

fn cursor_of(scope: Scope) -> String {
    cursor::encode(&scope, Key::Operator(key())).unwrap()
}

fn users(query: &str) -> Result<Read> {
    Read::parse(Operation::ListOperatorUsers, &HashMap::new(), query)
}

#[test]
fn a_list_takes_a_search_a_cursor_of_the_same_search_and_a_limit() {
    let query = format!(
        "search=Sam%40&limit=2&cursor={}",
        cursor_of(Scope::OperatorUsers(Some("Sam@".into())))
    );
    assert_eq!(
        users(&query).ok(),
        Some(Read::Users(ListQuery {
            search: Some("Sam@".into()),
            after: Some(key()),
            limit: 2,
        }))
    );
    assert_eq!(
        Read::parse(Operation::ListOperatorWorkspaces, &HashMap::new(), "").ok(),
        Some(Read::Workspaces(ListQuery {
            search: None,
            after: None,
            limit: 50,
        }))
    );
    let longest = "é".repeat(254);
    assert_eq!(
        users(&format!("search={longest}")).ok(),
        Some(Read::Users(ListQuery {
            search: Some(longest),
            after: None,
            limit: 50,
        }))
    );
}

#[test]
fn a_list_refuses_other_keys_repeated_keys_and_bad_values() {
    let other_list = cursor_of(Scope::OperatorWorkspaces(Some("Sam".into())));
    let other_search = cursor_of(Scope::OperatorUsers(Some("Alex".into())));
    for query in [
        "page=2".to_owned(),
        "search=a&search=b".to_owned(),
        "limit=0".to_owned(),
        "limit=101".to_owned(),
        "cursor=zz".to_owned(),
        format!("search=Sam&cursor={other_list}"),
        format!("search=Sam&cursor={other_search}"),
    ] {
        assert!(
            matches!(users(&query), Err(ApiError::ValidationFailed)),
            "{query}"
        );
    }
}

#[test]
fn a_blank_search_is_no_search_and_any_other_search_is_kept() {
    assert_eq!(
        users("search=").ok(),
        Some(Read::Users(ListQuery {
            search: None,
            after: None,
            limit: 50,
        }))
    );
    let unsearched = cursor_of(Scope::OperatorUsers(None));
    assert_eq!(
        users(&format!("search=%20%09&cursor={unsearched}")).ok(),
        Some(Read::Users(ListQuery {
            search: None,
            after: Some(key()),
            limit: 50,
        }))
    );
    for search in ["a\nb".to_owned(), " sam ".to_owned(), "a".repeat(300)] {
        let encoded: String = url::form_urlencoded::byte_serialize(search.as_bytes()).collect();
        assert_eq!(
            users(&format!("search={encoded}")).ok(),
            Some(Read::Users(ListQuery {
                search: Some(search.clone()),
                after: None,
                limit: 50,
            })),
            "{search:?}"
        );
    }
}

#[test]
fn a_detail_read_takes_a_uuid_and_no_query() {
    let id = "00000000-0000-0000-0000-000000000008";
    let params = |key: &str, value: &str| HashMap::from([(key.to_owned(), value.to_owned())]);
    assert_eq!(
        Read::parse(Operation::GetOperatorUser, &params("userId", id), "").ok(),
        Some(Read::User(UserId(Uuid::from_u128(8))))
    );
    assert_eq!(
        Read::parse(
            Operation::GetOperatorWorkspace,
            &params("workspaceId", id),
            ""
        )
        .ok(),
        Some(Read::Workspace(OrganizationId(Uuid::from_u128(8))))
    );
    for (value, query) in [("8", ""), (id, "limit=1")] {
        assert!(
            matches!(
                Read::parse(Operation::GetOperatorUser, &params("userId", value), query),
                Err(ApiError::ValidationFailed)
            ),
            "{value} {query}"
        );
    }
}
