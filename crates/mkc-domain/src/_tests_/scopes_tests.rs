//! The scopes that a set holds beyond the scopes that it was made from.

use crate::oauth_clients::MCP_OAUTH_SCOPES;
use crate::scopes::{Scope, ScopeSet};

fn held(scopes: &[Scope]) -> Vec<Scope> {
    let set: ScopeSet = scopes.iter().copied().collect();
    set.iter().collect()
}

#[test]
fn only_an_agent_scope_includes_another_scope() {
    for scope in Scope::ALL {
        let expected = match scope {
            Scope::AgentsRead => vec![Scope::AgentsRead, Scope::ThreadsRead],
            Scope::AgentsWrite => vec![Scope::AgentsWrite, Scope::ThreadsWrite],
            scope => vec![*scope],
        };
        assert_eq!(held(&[*scope]), expected);
    }
}

#[test]
fn the_app_and_the_server_read_the_same_scopes_of_an_outside_app() -> serde_json::Result<()> {
    let app: Vec<Scope> = serde_json::from_str(include_str!("../../data/outside-app-scopes.json"))?;
    assert_eq!(app, MCP_OAUTH_SCOPES);
    Ok(())
}
