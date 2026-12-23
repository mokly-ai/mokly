//! Deliver message attachments through the real Connect process and runner.

use std::fs;
use std::path::Path;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use mokly_link::host::HostConnection;
use mokly_link::socket::{Close, CloseCode, LinkEnd};
use runner_core::protocol::codec::Message;
use runner_core::protocol::commands::{BuiltinCommand, Command};
use runner_core::protocol::files::AttachmentPut;
use runner_core::protocol::handshake::{Capability, KnownCapability};
use runner_core::protocol::ids::{AttachmentId, CommandId, ThreadId};
use runner_core::protocol::turn_events::TurnEndState;
use runner_core::protocol::wire::{Count, PositiveCount};
use runner_transport::Transport;
use serde_json::Value;
use tempfile::TempDir;
use tokio::io::AsyncReadExt;

use super::checkout_tests::{commit, git};
use super::claude::{self, ClaudeMode};
use super::host::UpgradeReply;
use super::http::guarded;
use super::process_fixture::{Owned, checkout_with_viewer, start};
use super::process_path::Tool;
use super::runner_backend::{hello, open, ready, turn, turn_end, welcome_with_capabilities};
use super::runner_fixture::{UNUSED_GATEWAY, host};

const ATTACHMENT_ID: &str = "attachment-1";
const NAME: &str = "message.txt";
const CONTENTS: &[u8] = b"an attached file\n";
const THREAD: &str = "attachment-thread";

#[tokio::test]
async fn connect_keeps_message_attachments_out_of_git_status() {
    guarded(async {
        for root_rule in ["!.context/\n", ""] {
            let checkout = TempDir::new().unwrap();
            let home = TempDir::new().unwrap();
            let root = checkout.path();
            checkout_with_viewer(root);
            fs::write(root.join(".gitignore"), root_rule).unwrap();
            git(root, &["add", ".gitignore"]);
            commit(root);

            run_turn(root, home.path(), |child, file| {
                let expected = child
                    .run_folder()
                    .join("attachments")
                    .join(ATTACHMENT_ID)
                    .join(NAME);
                assert_eq!(file, expected);
            })
            .await;

            assert_eq!(
                git(
                    root,
                    &[
                        "status",
                        "--porcelain",
                        "--untracked-files=all",
                        "--",
                        ".context"
                    ]
                ),
                "",
                "repository .gitignore: {root_rule:?}"
            );
        }
    })
    .await;
}

#[tokio::test]
async fn connect_delivers_attachments_outside_the_checkout_with_tmpdir_inside() {
    guarded(async {
        let checkout = TempDir::new().unwrap();
        let root = checkout.path().canonicalize().unwrap();
        checkout_with_viewer(&root);
        let home = TempDir::new_in(&root).unwrap();

        run_turn(&root, home.path(), |_, file| {
            assert!(!file.starts_with(&root), "{file:?} is inside {root:?}");
        })
        .await;
    })
    .await;
}

async fn run_turn(checkout: &Path, home: &Path, check_path: impl FnOnce(&Owned, &Path)) {
    let stub = home.join("bin");
    claude::install(&stub, ClaudeMode::Complete);
    let mut host = host(vec![UpgradeReply::Open]).await;
    let (child, _stdout, mut stderr) = start(
        checkout,
        home,
        &host.endpoint,
        "plain",
        Some(&stub),
        &[Tool::Git, Tool::Python],
    );
    let HostConnection { link, ended } = host.opened.recv().await.unwrap();
    let transport = open(link.as_ref()).await;
    let hello = hello(transport.as_ref()).await;
    welcome_with_capabilities(
        transport.as_ref(),
        &hello,
        Count::ZERO,
        vec![Capability::Known(KnownCapability::Attachments)],
    )
    .await;
    ready(transport.as_ref()).await;
    let Message::Command(Command::Builtin(BuiltinCommand::Turn(mut turn))) =
        turn(THREAD, "attachment-turn", UNUSED_GATEWAY, None)
    else {
        panic!("expected a turn command");
    };
    let id = AttachmentId::new(ATTACHMENT_ID).unwrap();
    upload(transport.as_ref(), &id).await;
    turn.attachments = Some(vec![id]);
    transport
        .send(&Message::Command(Command::Builtin(BuiltinCommand::Turn(
            turn,
        ))))
        .await
        .unwrap();
    assert_eq!(turn_end(transport.as_ref()).await.1, TurnEndState::Finished);

    let launch = claude::record(checkout);
    let prompt = launch["prompt"].as_str().unwrap();
    let attachment = prompt
        .lines()
        .find_map(|line| line.strip_prefix("Attached file: "))
        .expect("the runner gives the agent the attachment");
    let attachment: Value = serde_json::from_str(attachment).unwrap();
    let file = Path::new(attachment["path"].as_str().unwrap());
    assert!(file.is_absolute(), "{file:?}");
    assert_eq!(fs::read(file).unwrap(), CONTENTS);
    check_path(&child, &file.canonicalize().unwrap());

    child.terminate();
    assert_eq!(
        ended.await,
        LinkEnd::PeerClosed(Close {
            code: CloseCode::NORMAL,
            reason: String::new(),
        })
    );
    let mut errors = String::new();
    stderr.read_to_string(&mut errors).await.unwrap();
    assert_eq!(child.wait().await.code(), Some(0), "{errors}");
}

async fn upload(transport: &dyn Transport, id: &AttachmentId) {
    let part = AttachmentPut {
        command_id: CommandId::new("upload-attachment").unwrap(),
        thread_id: ThreadId::new(THREAD).unwrap(),
        attachment_id: id.clone(),
        name: NAME.into(),
        media_type: "text/plain".into(),
        size_bytes: Count::new(CONTENTS.len() as u64).unwrap(),
        part_number: PositiveCount::ONE,
        part_count: PositiveCount::ONE,
        data: STANDARD.encode(CONTENTS),
    };
    transport
        .send(&Message::Command(Command::Builtin(
            BuiltinCommand::AttachmentPut(part),
        )))
        .await
        .unwrap();
}
