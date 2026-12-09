//! A socket logs its unusable status values twice at most, whatever their number.

#![allow(clippy::unwrap_used)]

use std::fmt;
use std::sync::{Arc, Mutex};

use bytes::Bytes;
use futures_util::stream;
use http_body::Frame;
use http_body_util::{BodyExt, StreamBody};
use mokly_link::host::{HostLinkMock, StatusLines};
use tokio::sync::Notify;
use tracing::field::{Field, Visit};
use tracing::{Event, Level, Subscriber};
use tracing_subscriber::Layer;
use tracing_subscriber::layer::{Context, SubscriberExt};
use unimock::{MockFn, Unimock, matching};

use super::super::records::LinkRecordsMock;
use super::super::test_support::{LINK, claim, guarded, state};
use super::CancellationToken;

/// One log event with its level and the debug text of each field.
#[derive(Debug, PartialEq, Eq)]
struct Logged {
    level: Level,
    fields: Vec<(&'static str, String)>,
}

#[derive(Clone, Default)]
struct Logs(Arc<Mutex<Vec<Logged>>>);

impl<S: Subscriber> Layer<S> for Logs {
    fn on_event(&self, event: &Event<'_>, _context: Context<'_, S>) {
        let mut fields = Fields::default();
        event.record(&mut fields);
        self.0.lock().unwrap().push(Logged {
            level: *event.metadata().level(),
            fields: fields.0,
        });
    }
}

#[derive(Default)]
struct Fields(Vec<(&'static str, String)>);

impl Visit for Fields {
    fn record_debug(&mut self, field: &Field, value: &dyn fmt::Debug) {
        self.0.push((field.name(), format!("{value:?}")));
    }
}

/// Five hundred lines that the host cannot use as sent, in four kinds: an empty
/// line, a branch line without its field, a line above 4 KiB, and a serve line
/// whose retry delay passes the stored limit.
fn unusable_lines(channel: u64) -> Vec<Bytes> {
    let long = format!(
        "{{\"type\":\"branch\",\"branch\":\"{}\"}}\n",
        "x".repeat(5000)
    );
    (0..125)
        .flat_map(|index| {
            let retry = u64::MAX - channel * 1000 - index;
            [
                Bytes::from_static(b"\n"),
                Bytes::from_static(b"{\"type\":\"branch\"}\n"),
                Bytes::from(long.clone()),
                Bytes::from(format!(
                    "{{\"type\":\"serve\",\"state\":\"stopped\",\"retryInSeconds\":{retry}}}\n"
                )),
            ]
        })
        .collect()
}

fn channel(chunks: Vec<Bytes>) -> StatusLines {
    let frames = chunks.into_iter().map(|chunk| Ok(Frame::data(chunk)));
    StatusLines::new(StreamBody::new(stream::iter(frames)).boxed_unsync())
}

#[tokio::test(start_paused = true)]
async fn status_task_logs_the_first_unusable_value_and_the_count_of_its_socket() {
    let logs = Logs::default();
    let _logging =
        tracing::subscriber::set_default(tracing_subscriber::registry().with(logs.clone()));
    let goodbye_saved = Arc::new(Notify::new());
    let saved = goodbye_saved.clone();
    let records = Unimock::new((
        LinkRecordsMock::record_serve
            .each_call(matching!(_, _))
            .answers(&|_, _, _| Ok(true)),
        LinkRecordsMock::record_goodbye
            .some_call(matching!(&LINK, _))
            .answers_arc(Arc::new(move |_, _, _| {
                saved.notify_one();
                Ok(())
            })),
        LinkRecordsMock::release
            .some_call(matching!(_, _, _))
            .answers(&|_, _, _, _| Ok(true)),
    ))
    .no_verify_in_drop();
    let link = Unimock::new((
        HostLinkMock::open_status
            .next_call(matching!())
            .answers(&|_| Box::pin(async { Ok(channel(unusable_lines(1))) })),
        HostLinkMock::open_status
            .next_call(matching!())
            .answers(&|_| {
                Box::pin(async {
                    let mut chunks = unusable_lines(2);
                    chunks.push(Bytes::from_static(b"{\"type\":\"goodbye\"}\n"));
                    Ok(channel(chunks))
                })
            }),
    ));
    let state = state(records);
    let ended = CancellationToken::new();
    guarded(async {
        tokio::join!(state.run_status(claim(), &link, ended.clone()), async {
            goodbye_saved.notified().await;
            ended.cancel();
        });
    })
    .await;

    let logged = logs.0.lock().unwrap();
    let link_id = LINK.to_string();
    let naming_link = logged
        .iter()
        .filter(|event| event.fields.contains(&("link_id", link_id.clone())))
        .count();
    assert_eq!(
        (logged.len(), naming_link),
        (2, 2),
        "log events, and those that name the link"
    );
    assert_eq!(
        *logged,
        [
            Logged {
                level: Level::WARN,
                fields: vec![
                    ("message", "unusable connect status".into()),
                    ("link_id", link_id.clone()),
                    (
                        "reason",
                        "[mokly-link/status] status line is not one JSON object".into(),
                    ),
                ],
            },
            Logged {
                level: Level::WARN,
                fields: vec![
                    ("message", "unusable connect status count".into()),
                    ("link_id", link_id),
                    ("count", "1000".into()),
                ],
            },
        ]
    );
}
