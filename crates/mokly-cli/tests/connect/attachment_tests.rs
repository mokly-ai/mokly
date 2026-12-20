//! Deliver message attachments through the real Connect process and runner.

use std::fs::{self, Permissions};
use std::io;
use std::os::unix::fs::{PermissionsExt, symlink};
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
use rustix::io::Errno;
use rustix::process::geteuid;
use tempfile::TempDir;
use tokio::io::AsyncReadExt;

use super::checkout_tests::{commit, git};
use super::claude::{self, ClaudeMode};
use super::host::UpgradeReply;
use super::http::guarded;
use super::process_fixture::{checkout_with_viewer, start};
use super::process_path::Tool;
use super::runner_backend::{hello, open, ready, turn, turn_end, welcome_with_capabilities};
use super::runner_fixture::{UNUSED_GATEWAY, host};

const CONTEXT: &str = ".context";
const ATTACHMENTS: &str = ".context/attachments";
const NAME: &str = "message.txt";
const CONTENTS: &[u8] = b"an attached file\n";
const THREAD: &str = "attachment-thread";
const WARNING: &str = "! Connect could not prepare .context/attachments/.gitignore: ";

#[tokio::test]
async fn connect_keeps_message_attachments_out_of_git_status() {
    guarded(async {
        for root_rule in ["!.context/\n", ""] {
            let checkout = TempDir::new().unwrap();
            let root = checkout.path();
            checkout_with_viewer(root);
            fs::write(root.join(".gitignore"), root_rule).unwrap();
            git(root, &["add", ".gitignore"]);
            commit(root);
            let attachment_id = AttachmentId::new("attachment-1").unwrap();

            run_turn(root, Some(&attachment_id)).await;

            let attachments = root.join(ATTACHMENTS);
            let file = attachments.join(attachment_id.as_str()).join(NAME);
            assert_eq!(fs::read(&file).ok().as_deref(), Some(CONTENTS), "{file:?}");
            assert_eq!(
                git(
                    root,
                    &[
                        "status",
                        "--porcelain",
                        "--untracked-files=all",
                        "--",
                        CONTEXT
                    ]
                ),
                "",
                "repository .gitignore: {root_rule:?}"
            );
            assert_eq!(fs::read(attachments.join(".gitignore")).unwrap(), b"*\n");
            let exclude = fs::read_to_string(root.join(".git/info/exclude")).unwrap();
            assert!(
                exclude.lines().any(|line| line == "/.context/"),
                "{exclude}"
            );
        }
    })
    .await;
}

#[tokio::test]
async fn connect_preserves_an_existing_attachment_gitignore() {
    guarded(async {
        let checkout = TempDir::new().unwrap();
        let root = checkout.path();
        checkout_with_viewer(root);
        let attachments = root.join(ATTACHMENTS);
        fs::create_dir_all(&attachments).unwrap();
        let ignore = attachments.join(".gitignore");
        fs::write(&ignore, b"# Local rules\n*\n").unwrap();

        run_turn(root, None).await;

        assert_eq!(fs::read(ignore).unwrap(), b"# Local rules\n*\n");
    })
    .await;
}

#[tokio::test]
async fn connect_warns_once_and_runs_a_turn_when_context_is_a_file_or_link() {
    guarded(async {
        for link in [false, true] {
            let checkout = TempDir::new().unwrap();
            let root = checkout.path();
            checkout_with_viewer(root);
            let outside = TempDir::new().unwrap();
            let context = root.join(CONTEXT);
            let sentinel = if link {
                symlink(outside.path(), &context).unwrap();
                outside.path().join("kept.txt")
            } else {
                context.clone()
            };
            fs::write(&sentinel, b"keep this file").unwrap();

            let errors = run_turn(root, None).await;

            assert_eq!(
                warnings(&errors).count(),
                1,
                "context is a link: {link}, stderr: {errors:?}"
            );
            assert_eq!(
                fs::read_link(&context).ok().as_deref(),
                link.then(|| outside.path())
            );
            assert_eq!(fs::read(sentinel).unwrap(), b"keep this file");
            assert!(!outside.path().join("attachments").try_exists().unwrap());
        }
    })
    .await;
}

#[tokio::test]
async fn connect_warns_once_and_runs_a_turn_when_it_cannot_write_attachment_gitignore() {
    guarded(async {
        let checkout = TempDir::new().unwrap();
        let root = checkout.path();
        checkout_with_viewer(root);
        let folder = root.join(ATTACHMENTS);
        // Root can write to a read-only directory. Block the path with a file there.
        let cause = if geteuid().is_root() {
            fs::create_dir(root.join(CONTEXT)).unwrap();
            fs::write(&folder, "blocks the folder").unwrap();
            Errno::NOTDIR
        } else {
            fs::create_dir_all(&folder).unwrap();
            fs::set_permissions(&folder, Permissions::from_mode(0o500)).unwrap();
            Errno::ACCESS
        };

        let errors = run_turn(root, None).await;

        let expected = format!("{WARNING}{}.", io::Error::from(cause));
        assert_eq!(
            warnings(&errors).collect::<Vec<_>>(),
            [expected],
            "{errors}"
        );
        assert!(!folder.join(".gitignore").is_file());
    })
    .await;
}

fn warnings(errors: &str) -> impl Iterator<Item = &str> {
    errors.lines().filter(|line| line.starts_with(WARNING))
}

async fn run_turn(checkout: &Path, attachment: Option<&AttachmentId>) -> String {
    let home = TempDir::new().unwrap();
    let stub = home.path().join("bin");
    claude::install(&stub, ClaudeMode::Complete);
    let mut host = host(vec![UpgradeReply::Open]).await;
    let (child, _stdout, mut stderr) = start(
        checkout,
        home.path(),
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
    if let Some(id) = attachment {
        upload(transport.as_ref(), id).await;
        turn.attachments = Some(vec![id.clone()]);
    }
    transport
        .send(&Message::Command(Command::Builtin(BuiltinCommand::Turn(
            turn,
        ))))
        .await
        .unwrap();
    assert_eq!(turn_end(transport.as_ref()).await.1, TurnEndState::Finished);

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
    errors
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
