//! The model gateway's read of one sealed login by its ID.

use mkc_store_interface::agent_logins::{AgentLoginKind, AgentLoginWrite, StoredAgentLogin};
use uuid::Uuid;

use super::support::{AGENT, Fixture, PERSONAL, WORKSPACE_OWNER, write};

#[test]
fn sealed_read_returns_the_stored_row_of_each_owner() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let personal = AgentLoginWrite {
        secret: vec![4, 5, 6],
        ..write(PERSONAL, 5, AgentLoginKind::Subscription)
    };
    let workspace = AgentLoginWrite {
        secret_key_id: "second-key".into(),
        secret: vec![7, 8],
        ..write(WORKSPACE_OWNER, 6, AgentLoginKind::Endpoint)
    };
    fixture.edit(|queries| {
        queries.save_agent_login(&personal)?;
        queries.save_agent_login(&workspace)
    });

    assert_eq!(
        fixture.read(|queries| queries.agent_login_by_id(Uuid::from_u128(5))),
        Some(StoredAgentLogin {
            id: Uuid::from_u128(5),
            owner: PERSONAL,
            agent: AGENT,
            kind: AgentLoginKind::Subscription,
            secret_key_id: "first-key".into(),
            secret: vec![4, 5, 6],
        })
    );
    assert_eq!(
        fixture.read(|queries| queries.agent_login_by_id(Uuid::from_u128(6))),
        Some(StoredAgentLogin {
            id: Uuid::from_u128(6),
            owner: WORKSPACE_OWNER,
            agent: AGENT,
            kind: AgentLoginKind::Endpoint,
            secret_key_id: "second-key".into(),
            secret: vec![7, 8],
        })
    );
    assert_eq!(
        fixture.read(|queries| queries.agent_login_by_id(Uuid::from_u128(7))),
        None
    );
}
