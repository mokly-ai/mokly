//! The real upload coordinator and rich reporter agree across nonempty and empty re-plans.

use std::collections::BTreeSet;
use std::path::Path;
use std::sync::{Arc, Mutex, mpsc};
use std::time::Duration;

use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::{Message, Redactor};
use mokly_git::command::CancellationMock;
use mokly_model::fixed;
use mokly_model::output::artifact::Artifact;
use mokly_model::output::ownership::{Entry, Ownership};
use mokly_model::output::repository::Repository;
use mokly_model::output::upload::{BuildInventory, Publication};
use mokly_model::output::upload_fields::{Branch, ConfigPath};
use mokly_model::output::validation::{INDEX, MANIFEST, digest};
use mokly_model::versions::EXPORT_OWNERSHIP;
use mokly_publish::exchange::{Client, Exchange};
use mokly_publish::http::{Body, HttpMock, Response, Step};
use mokly_publish::redaction::Secret;
use mokly_publish::runtime::{self, ClockMock};
use mokly_publish::settings::Settings;
use mokly_publish::snapshot::{BlobSourceMock, Prepared};
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

use crate::terminal::TerminalMock;

use super::{Lines, State};

fn prepared() -> Arc<Prepared> {
    let publication = Publication {
        mokly_version: "0.14.0".into(),
        repository: Repository::parse("example.com/team/site").unwrap(),
        branch: Branch::new("feature").unwrap(),
        head_sha: "a".repeat(40),
        pull_request: None,
    };
    let metadata = publication
        .metadata(&BuildInventory {
            config_path: ConfigPath::new(Path::new("/repo/mokly.config.json"), Path::new("/repo"))
                .unwrap(),
            exported_at: "2026-09-26T12:00:00.000Z".into(),
            comparison: None,
        })
        .unwrap();
    let contents = [
        ("index.html", "shell"),
        ("404.html", "shell"),
        ("static/one.txt", "one"),
        ("static/copy.txt", "one"),
        ("static/two.txt", "two"),
        (INDEX, r#"{"schemaVersion":11}"#),
    ];
    let manifest = metadata.bytes().unwrap();
    let mut files = contents
        .iter()
        .map(|(path, bytes)| (*path, bytes.as_bytes()))
        .chain([(MANIFEST, manifest.as_slice())])
        .map(|(path, bytes)| Entry {
            path: path.into(),
            sha256: digest(bytes),
            size: bytes.len() as u64,
        })
        .collect::<Vec<_>>();
    files.sort_by(|a, b| a.path.cmp(&b.path));
    let source = Arc::new(Unimock::new(
        BlobSourceMock::read
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, entry| {
                let (_, bytes) = contents
                    .iter()
                    .find(|(path, _)| *path == entry.path)
                    .unwrap();
                Ok(bytes.as_bytes().to_vec())
            })),
    ));
    let artifact = Artifact {
        directory: "/private/site".into(),
        ownership: Ownership {
            schema_version: EXPORT_OWNERSHIP,
            files,
        },
        metadata: Some(metadata),
    };
    Arc::new(Prepared::new(artifact, source).unwrap())
}

fn response(status: u16) -> Response {
    Response {
        status,
        content_type: Some("application/json".into()),
        retry_after: None,
        body: Body::Bytes(Vec::new().into()),
    }
}

fn plan(missing: BTreeSet<String>) -> Response {
    Response { body: Body::Bytes(serde_json::to_vec(&json!({
        "schemaVersion":1, "upload":{"id":"round","expiresAt":"2099-01-01T00:00:00.000Z"},
        "missing":missing, "blobUrl":"https://example.com/blobs/{sha256}", "completeUrl":"https://example.com/complete"
    })).unwrap().into()), ..response(200) }
}

fn reporter(lines: Arc<Mutex<Vec<String>>>) -> Arc<Lines> {
    let terminal = Arc::new(Unimock::new((
        TerminalMock::columns.each_call(matching!()).returns(None),
        TerminalMock::stdout
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, text| {
                lines.lock().unwrap().push(text.to_string())
            })),
    )));
    let (stop, _) = mpsc::channel();
    Arc::new(Lines {
        clock: Arc::new(Unimock::new(())),
        cwd: "/repo".into(),
        style: Style {
            mode: Mode::Rich,
            color: false,
            ascii: true,
            columns: 200,
        },
        redactor: Arc::new(Redactor::collect(&[], None)),
        terminal,
        state: Arc::new(Mutex::new(State::default())),
        stop,
        timer: Mutex::new(None),
        mode: super::ProgressMode::Spinner,
    })
}

#[tokio::test]
async fn real_exchange_restarts_rich_progress_for_a_different_nonempty_missing_set() {
    exercise(false).await;
}

#[tokio::test]
async fn real_exchange_restores_the_rich_base_label_for_an_empty_replan() {
    exercise(true).await;
}

async fn exercise(empty: bool) {
    let first = plan([digest(b"one"), digest(b"two")].into());
    let second = plan(if empty {
        BTreeSet::new()
    } else {
        [digest(b"shell")].into()
    });
    let first_calls = (
        HttpMock::send
            .next_call(matching!((request,_) if request.step == Step::Plan))
            .answers_arc(Arc::new(move |_, _, _| {
                let value = first.clone();
                Box::pin(async { Ok(value) })
            })),
        HttpMock::send
            .next_call(matching!((request,_) if request.step == Step::Blob))
            .answers(&|_, _, _| Box::pin(async { Ok(response(204)) }))
            .n_times(2),
        HttpMock::send
            .next_call(matching!((request,_) if request.step == Step::Complete))
            .answers(&|_, _, _| Box::pin(async { Ok(response(409)) })),
        HttpMock::send
            .next_call(matching!((request,_) if request.step == Step::Plan))
            .answers_arc(Arc::new(move |_, _, _| {
                let value = second.clone();
                Box::pin(async { Ok(value) })
            })),
    );
    let last_call = HttpMock::send
        .next_call(matching!((request,_) if request.step == Step::Complete))
        .answers(&|_, _, _| Box::pin(async { Ok(response(201)) }));
    let http = if empty {
        Unimock::new((first_calls, last_call))
    } else {
        Unimock::new((
            first_calls,
            HttpMock::send
                .next_call(matching!((request,_) if request.step == Step::Blob))
                .answers(&|_, _, _| Box::pin(async { Ok(response(204)) })),
            last_call,
        ))
    };
    let captured = Arc::new(Mutex::new(Vec::new()));
    let output = reporter(captured.clone());
    let client: &dyn Exchange = &Client {
        http: Arc::new(http),
        clock: Arc::new(Unimock::new(
            ClockMock::now
                .each_call(matching!())
                .returns(1_790_424_000_000_i64),
        )),
        reporter: output.clone(),
    };
    let cancellation = Unimock::new((
        CancellationMock::is_cancelled
            .each_call(matching!())
            .returns(false),
        runtime::CancellationMock::cancelled
            .each_call(matching!())
            .answers(&|_| Box::pin(std::future::pending())),
    ));
    let upload = prepared();
    let receipt = client
        .publish(
            upload.as_ref(),
            &Settings::new("https://example.com/plan", Secret::new("synthetic"), 1).unwrap(),
            &cancellation,
        )
        .await
        .unwrap();
    {
        let lines = captured.lock().unwrap();
        let resets: Vec<_> = lines
            .iter()
            .enumerate()
            .filter(|(_, line)| line.ends_with("Uploading catalogue"))
            .map(|(index, _)| index)
            .collect();
        assert_eq!(resets.len(), 2);
        let first_start = lines
            .iter()
            .position(|line| line.contains("Uploading 2 of 5 files"))
            .unwrap();
        let first_done = lines
            .iter()
            .position(|line| line.contains("Uploading 5 of 5 files"))
            .unwrap();
        assert!(resets[0] < first_start && first_start < first_done && first_done < resets[1]);
        if empty {
            assert_eq!(resets[1] + 1, lines.len());
            assert_eq!(
                output.state.lock().unwrap().label,
                Some(Message::from(fixed!("Uploading catalogue")))
            );
        } else {
            assert!(lines[resets[1] + 1].contains("Uploading 2 of 4 files"));
            assert!(lines.last().unwrap().contains("Uploading 4 of 4 files"));
        }
    }
    assert_eq!(receipt.uploaded, if empty { 5 } else { 7 });
    assert_eq!(receipt.unchanged, if empty { 2 } else { 0 });
    output.published(&receipt, Duration::ZERO);
    assert!(output.state.lock().unwrap().label.is_none());
}
