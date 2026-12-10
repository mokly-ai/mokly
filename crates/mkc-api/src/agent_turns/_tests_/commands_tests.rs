//! The turn command identities and their fixed instructions.

#![allow(clippy::unwrap_used)]

use mkc_domain::values::{AgentEffort, AgentModel, SessionAgent};
use mkc_store_interface::agent_session_messages::SessionMessage;
use runner_protocol::credentials::{LoginKind, TurnCredential};
use runner_protocol::sensitive::SensitiveString;
use uuid::Uuid;

use super::{BASE_INSTRUCTIONS, TurnCommands};

#[test]
fn turn_message_and_stop_have_stable_distinct_command_ids() {
    let commands = TurnCommands {
        session: Uuid::from_u128(5),
        turn: Uuid::from_u128(7),
    };
    let message = SessionMessage {
        id: Uuid::from_u128(8),
        body: "Change the header".into(),
        model: AgentModel::Sonnet,
        effort: AgentEffort::Max,
    };
    let started = commands
        .start(
            SessionAgent::Claude,
            &message,
            TurnCredential {
                gateway_url: "https://gateway.example.test".into(),
                token: SensitiveString::new("fixture-token"),
                login_kind: LoginKind::ApiKey,
                account: None,
                prompt_cache_ttl: None,
                git_credential_url: None,
            },
            None,
        )
        .unwrap();
    let steered = commands.message(&message).unwrap();
    let stopped = commands.stop().unwrap();
    assert_eq!(
        [
            started.command_id().as_str(),
            steered.command_id().as_str(),
            stopped.command_id().as_str()
        ],
        [
            "turn-00000000-0000-0000-0000-000000000007",
            "message-00000000-0000-0000-0000-000000000008-00000000-0000-0000-0000-000000000007",
            "stop-00000000-0000-0000-0000-000000000007",
        ]
    );
}

#[test]
fn base_instructions_leave_git_actions_to_the_member() {
    let instructions = BASE_INSTRUCTIONS.to_ascii_lowercase();
    for forbidden in ["commit", "push", "pull request"] {
        assert!(!instructions.contains(forbidden), "found {forbidden}");
    }
}
