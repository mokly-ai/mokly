//! Login precedence for new turns.

use uuid::Uuid;

use crate::agent_logins::{AgentLogin, AgentLoginKind, TurnLogin, TurnLoginCandidates};

#[test]
fn selects_personal_then_workspace_then_mokly_credits() {
    let personal = AgentLogin {
        id: Uuid::from_u128(1),
        kind: AgentLoginKind::Subscription,
    };
    let workspace = AgentLogin {
        id: Uuid::from_u128(2),
        kind: AgentLoginKind::Endpoint,
    };
    for (personal, workspace, expected) in [
        (
            Some(personal),
            Some(workspace),
            TurnLogin::Personal(personal),
        ),
        (Some(personal), None, TurnLogin::Personal(personal)),
        (None, Some(workspace), TurnLogin::Workspace(workspace)),
        (None, None, TurnLogin::MoklyCredits),
    ] {
        assert_eq!(
            TurnLoginCandidates {
                personal,
                workspace
            }
            .select(),
            expected
        );
    }
}
