//! Connect redacts serve diagnostics while the child starts, exits, and stops.

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::Path;
use std::process::Command;

use mokly_link::wire::CliVersion;
use mokly_link::wire::status::{ServeSource, ServeState};
use tempfile::TempDir;
use tokio::io::AsyncReadExt;

use super::checkout_tests::{commit, git, init};
use super::host::{CODE, ExchangeReply, TOKEN, TestHost, UpgradeReply};
use super::http::guarded;
use super::process_fixture::start;
use super::process_path::Tool;
use super::run_tests::next_serve;

#[tokio::test]
async fn connect_redacts_serve_stderr_and_replaces_long_lines_through_exit() {
    guarded(async {
        let checkout = TempDir::new().unwrap();
        let home = TempDir::new().unwrap();
        write_checkout_cli(checkout.path());
        init(checkout.path());
        commit(checkout.path());
        git(
            checkout.path(),
            &[
                "remote",
                "add",
                "origin",
                "https://git.example/team/site.git",
            ],
        );
        let mut host = TestHost::start(vec![ExchangeReply::Accept], vec![UpgradeReply::Open]).await;
        let (child, _stdout, mut stderr) = start(
            checkout.path(),
            home.path(),
            &host.endpoint,
            "plain",
            None,
            &[Tool::Git, Tool::Cat],
        );
        let diagnostics = tokio::spawn(async move {
            let mut text = String::new();
            stderr.read_to_string(&mut text).await.unwrap();
            text
        });
        let link = host.opened.recv().await.unwrap();
        let mut statuses = link.link.open_status().await.unwrap();
        let ready = loop {
            let state = next_serve(&mut statuses).await;
            if matches!(state, ServeState::Ready { .. }) {
                break state;
            }
        };
        assert_eq!(
            ready,
            ServeState::Ready {
                source: ServeSource::Checkout,
                version: CliVersion::new("2.3.4").unwrap(),
            }
        );

        child.terminate();
        let exit = child.wait().await;
        assert_eq!(exit.code(), Some(0));

        let text = diagnostics.await.unwrap();
        let lines = text.lines().collect::<Vec<_>>();
        assert_eq!(
            lines.first().copied(),
            Some("literal [redacted] [redacted]")
        );
        assert_eq!(
            lines.len(),
            6,
            "stderr line prefixes: {:?}",
            lines
                .iter()
                .map(|line| &line[..line.floor_char_boundary(72)])
                .collect::<Vec<_>>()
        );
        assert_eq!(lines[1], "encoded [redacted] [redacted]");
        assert_eq!(lines[2].len(), 65_501);
        let (padding, tail) = lines[2].split_at(65_491);
        assert!(padding.bytes().all(|byte| byte == b' '));
        assert_eq!(tail, "[redacted]");
        assert_eq!(lines[3], "! A serve output line was too long to show.");
        assert_eq!(lines[4], "last before exit [redacted] [redacted]");
        assert_eq!(lines[5], "last during stop [redacted] [redacted]");
        for secret in [CODE, TOKEN, &encoded(CODE), &encoded(TOKEN)] {
            assert!(!text.contains(secret));
        }
    })
    .await;
}

fn write_checkout_cli(root: &Path) {
    fs::write(
        root.join("mokly.config.json"),
        r#"{"moduleResolution":{"packageRoots":["tools/cli"]}}"#,
    )
    .unwrap();
    fs::create_dir(root.join("specs")).unwrap();
    fs::write(
        root.join("specs/home.screen.html"),
        "---\ntitle: Home\n---\n<h1>Home</h1>",
    )
    .unwrap();
    assert!(
        Command::new("mkfifo")
            .arg(root.join("hold-serve"))
            .status()
            .unwrap()
            .success()
    );
    let package = root.join("tools/cli");
    let cli = package.join("node_modules/.bin/mokly");
    fs::create_dir_all(cli.parent().unwrap()).unwrap();
    fs::write(package.join("package.json"), "{}").unwrap();
    let encoded_code = encoded(CODE);
    let encoded_token = encoded(TOKEN);
    let script = format!(
        r#"#!/bin/sh
case "$*" in
    '--version') printf '%s\n' '2.3.4'; exit 0 ;;
    'serve --help') printf '%s\n' '      --host-origin <ORIGIN>'; exit 0 ;;
esac
if [ -f .started ]; then
    exec 3>&2 2>/dev/null
    trap 'printf "%s" "last during stop {encoded_token} {CODE}" >&3; exit 0' TERM
    printf '%s\n' '{{"state":"listening","url":"http://127.0.0.1:43210"}}' '{{"state":"ready"}}'
    cat hold-serve >/dev/null 2>&1 &
    wait "$!"
else
    : > .started
    printf '%s\n' 'literal {CODE} {TOKEN}' 'encoded {encoded_code} {encoded_token}' >&2
    printf '%65491s%s\n' '' '{encoded_token}' >&2
    printf '%65492s%s\n' '' '{encoded_token}' >&2
    printf '%s' 'last before exit {TOKEN} {encoded_code}' >&2
fi
"#
    );
    fs::write(&cli, script).unwrap();
    fs::set_permissions(&cli, fs::Permissions::from_mode(0o700)).unwrap();
}

fn encoded(secret: &str) -> String {
    secret.bytes().map(|byte| format!("%{byte:02X}")).collect()
}
