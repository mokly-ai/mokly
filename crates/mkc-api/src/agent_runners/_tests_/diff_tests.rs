//! The diff deadline, reply routing and channel lifetime.

#![allow(clippy::unwrap_used)]

use std::array;
use std::pin::pin;
use std::sync::Arc;
use std::task::Poll;
use std::time::Duration;

use futures_util::poll;
use runner_protocol::commands::{BuiltinCommand, Command};
use runner_protocol::files::reads::{DiffContent, FileDiffOutcome, FileDiffReply};
use runner_protocol::ids::{CommandId, RootId};
use tokio::sync::{Notify, mpsc};
use tokio::time::advance;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::connect::link::{RunnerDiffError, RunnerDiffRequest};

use super::super::sender::RunnerSenderMock;
use super::RunnerDiffChannels;

const LINK: Uuid = Uuid::from_u128(20);

fn request() -> RunnerDiffRequest {
    RunnerDiffRequest {
        root_id: RootId::new("repo").unwrap(),
        path: "file.txt".into(),
    }
}

#[tokio::test(start_paused = true)]
async fn runner_diff_times_out_at_ten_seconds_including_the_slot_wait() {
    let allow_send = Arc::new(Notify::new());
    let slot = allow_send.clone();
    let sender = Unimock::new(RunnerSenderMock::send.some_call(matching!(_)).answers_arc(
        Arc::new(move |_, _| {
            let slot = slot.clone();
            Box::pin(async move {
                slot.notified().await;
                Ok(())
            })
        }),
    ));
    let channels = Arc::new(RunnerDiffChannels::default());
    let _channel = channels.register(LINK, Arc::new(sender));
    let mut read = pin!(channels.diff(LINK, request()));
    assert_eq!(poll!(&mut read), Poll::Pending);

    advance(Duration::from_secs(9)).await;
    allow_send.notify_one();
    advance(Duration::from_millis(999)).await;
    assert_eq!(poll!(&mut read), Poll::Pending);

    advance(Duration::from_millis(1)).await;
    assert_eq!(poll!(&mut read), Poll::Ready(Err(RunnerDiffError::Timeout)));
}

#[tokio::test(start_paused = true)]
async fn runner_diff_routes_matching_replies_and_releases_reads_on_close() {
    let (sent, mut commands) = mpsc::unbounded_channel();
    let sender = Unimock::new(RunnerSenderMock::send.each_call(matching!(_)).answers_arc(
        Arc::new(move |_, command| {
            sent.send(command).unwrap();
            Box::pin(async { Ok(()) })
        }),
    ));
    let channels = Arc::new(RunnerDiffChannels::default());
    let channel = channels.register(LINK, Arc::new(sender));
    let mut first = pin!(channels.diff(LINK, request()));
    let mut second = pin!(channels.diff(LINK, request()));
    let mut third = pin!(channels.diff(LINK, request()));
    assert_eq!(poll!(&mut first), Poll::Pending);
    assert_eq!(poll!(&mut second), Poll::Pending);
    assert_eq!(poll!(&mut third), Poll::Pending);

    let [first_id, second_id, third_id] = array::from_fn(|_| {
        let Command::Builtin(BuiltinCommand::FileDiff(command)) = commands.try_recv().unwrap()
        else {
            unreachable!("expected a diff command");
        };
        command.command_id
    });
    assert_ne!(first_id, second_id);
    assert_ne!(third_id, second_id);
    let result = |old_content, new_content| FileDiffOutcome::Success {
        ok: Default::default(),
        diff: DiffContent {
            path: "file.txt".into(),
            display_path: None,
            base_branch: None,
            display_base_branch: None,
            old_content,
            new_content,
            patch: "-old\n+new\n".into(),
            binary: false,
        },
    };
    channel.reply(FileDiffReply {
        command_id: CommandId::new("diff-expired").unwrap(),
        result: result(None, None),
    });
    assert_eq!(poll!(&mut second), Poll::Pending);

    channel.reply(FileDiffReply {
        command_id: second_id,
        result: result(Some("old".into()), Some("new".into())),
    });
    assert_eq!(poll!(&mut second), Poll::Ready(Ok(result(None, None))));
    assert_eq!(poll!(&mut first), Poll::Pending);
    assert_eq!(poll!(&mut third), Poll::Pending);

    drop(channel);
    assert_eq!(
        poll!(&mut first),
        Poll::Ready(Err(RunnerDiffError::Offline))
    );
    assert_eq!(
        poll!(&mut third),
        Poll::Ready(Err(RunnerDiffError::Offline))
    );
}
