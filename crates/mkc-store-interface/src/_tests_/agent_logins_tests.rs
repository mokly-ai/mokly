//! Login precedence for new turns.

use uuid::Uuid;

use crate::agent_logins::{AgentLogin, AgentLoginKind, TurnLogin, TurnLoginCandidates};

#[test]
fn selects_ready_personal_then_ready_workspace_then_mokly_credits() {
    let personal = AgentLogin {
        id: Uuid::from_u128(1),
        kind: AgentLoginKind::Subscription,
        refused: false,
    };
    let workspace = AgentLogin {
        id: Uuid::from_u128(2),
        kind: AgentLoginKind::Endpoint,
        refused: false,
    };
    let refused_personal = AgentLogin {
        refused: true,
        ..personal
    };
    let refused_workspace = AgentLogin {
        refused: true,
        ..workspace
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
        (
            Some(refused_personal),
            Some(workspace),
            TurnLogin::Workspace(workspace),
        ),
        (
            Some(refused_personal),
            Some(refused_workspace),
            TurnLogin::MoklyCredits,
        ),
        (None, Some(refused_workspace), TurnLogin::MoklyCredits),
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
