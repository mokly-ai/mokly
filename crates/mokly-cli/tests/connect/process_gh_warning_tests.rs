//! Run the real binary when it cannot prepare the `gh` wrapper.

use std::env;
use std::path::PathBuf;

use runner_core::protocol::turn_events::TurnEndState;
use runner_core::protocol::wire::Count;
use tempfile::TempDir;
use tokio::io::AsyncReadExt;

use super::claude::{self, ClaudeMode};
use super::gh;
use super::host::{ExchangeReply, TestHost, UpgradeReply};
use super::http::guarded;
use super::process_fixture::{checkout_with_viewer, start_with_search_paths};
use super::process_path::{Tool, child_path_entries};
use super::runner_backend::{hello, open, ready, turn, turn_end, welcome};
use super::runner_fixture::UNUSED_GATEWAY;

#[tokio::test]
async fn connect_process_warns_once_and_runs_a_turn_when_the_gh_wrapper_cannot_be_prepared() {
    guarded(async {
        let checkout = TempDir::new().unwrap();
        let home = TempDir::new().unwrap();
        let stub_bin = home.path().join("bin");
        claude::install(&stub_bin, ClaudeMode::Complete);
        gh::install(&stub_bin, 0);
        checkout_with_viewer(checkout.path());
        let mut entries =
            child_path_entries(home.path(), Some(&stub_bin), &[Tool::Git, Tool::Python]);
        entries.push(PathBuf::from("/an entry that the environment file\ncannot hold"));
        let path = env::join_paths(&entries).unwrap();
        let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
        let (child, _stdout, stderr) = start_with_search_paths(
            checkout.path(),
            home.path(),
            &host.endpoint,
            "plain",
            &path,
            None,
            None,
        );
        let errors = tokio::spawn(async move {
            let mut stderr = stderr;
            let mut text = String::new();
            stderr.read_to_string(&mut text).await.unwrap();
            text
        });
        let link = host.opened.recv().await.unwrap();
        let run_folder = child.run_folder();

        let transport = open(link.link.as_ref()).await;
        welcome(
            transport.as_ref(),
            &hello(transport.as_ref()).await,
            Count::ZERO,
        )
        .await;
        ready(transport.as_ref()).await;
        transport
            .send(&turn("thread", "unwrapped-turn", UNUSED_GATEWAY, None))
            .await
            .unwrap();
        let (turn, state) = turn_end(transport.as_ref()).await;
        assert_eq!(
            (turn.turn_id.as_str(), state),
            ("unwrapped-turn", TurnEndState::Finished)
        );
        assert_eq!(
            claude::record(checkout.path())["search_paths"]["PATH"],
            path.to_str().unwrap(),
            "Claude must get the PATH of the command, with no wrapper folder in {run_folder:?}"
        );

        child.terminate();
        assert_eq!(child.wait().await.code(), Some(0));
        let stderr = errors.await.unwrap();
        assert_eq!(
            stderr
                .lines()
                .filter(|line| line.contains("gh helper"))
                .collect::<Vec<_>>(),
            ["! Connect could not prepare the gh helper: the PATH cannot be written to the environment file."],
            "{stderr}"
        );
    })
    .await;
}
