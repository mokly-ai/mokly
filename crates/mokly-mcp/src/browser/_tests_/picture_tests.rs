//! The DevTools steps and the clip of each layout, against a scripted browser
//! on an in-memory pipe.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use mokly_model::axes::{ColorScheme, Viewport};
use serde_json::{Value, json};
use tokio::io::{AsyncWriteExt, duplex, split};
use url::Url;

use crate::browser::capture::{Layout, Picture, PictureRequest};
use crate::browser::cdp::{Cdp, CdpError};
use crate::browser::frames::FrameReader;

use super::take;

const DOCUMENT: &str = "http://127.0.0.1:4173/static/page/index.html";

/// The answers to the steps up to the load and the fonts, with the load event
/// of the document after the answer of `Page.navigate`.
fn loaded(navigated: &str) -> Vec<String> {
    vec![
        r#"{"id":1,"result":{"targetId":"T"}}"#.into(),
        r#"{"id":2,"result":{"sessionId":"S"}}"#.into(),
        r#"{"id":3,"result":{},"sessionId":"S"}"#.into(),
        r#"{"id":4,"result":{},"sessionId":"S"}"#.into(),
        r#"{"id":5,"result":{},"sessionId":"S"}"#.into(),
        r#"{"id":6,"result":{},"sessionId":"S"}"#.into(),
        format!(r#"{{"id":7,"result":{navigated},"sessionId":"S"}}"#),
        r#"{"method":"Page.loadEventFired","params":{"timestamp":1},"sessionId":"S"}"#.into(),
        r#"{"id":8,"result":{"result":{"type":"boolean","value":true}},"sessionId":"S"}"#.into(),
    ]
}

/// Run the steps against the answers, and give the result and each command
/// that the browser received.
async fn run(
    request: PictureRequest,
    answers: Vec<String>,
) -> (Result<Picture, CdpError>, Vec<Value>) {
    let (server, browser) = duplex(1 << 20);
    let (server_reads, server_writes) = split(server);
    let (browser_reads, mut browser_writes) = split(browser);
    for answer in answers {
        browser_writes.write_all(answer.as_bytes()).await.unwrap();
        browser_writes.write_all(&[0]).await.unwrap();
    }
    browser_writes.shutdown().await.unwrap();
    let result = {
        let mut cdp = Cdp::new(Box::new(server_reads), Box::new(server_writes), 1 << 20);
        take(&mut cdp, &request).await
    };
    let mut reader = FrameReader::new(Box::new(browser_reads), 1 << 20);
    let mut commands = Vec::new();
    let mut message = Vec::new();
    while reader.next(&mut message).await.unwrap() {
        commands.push(serde_json::from_slice(&message).unwrap());
    }
    (result, commands)
}

fn request(viewport: Viewport, scheme: ColorScheme, layout: Layout) -> PictureRequest {
    PictureRequest {
        url: Url::parse(DOCUMENT).unwrap(),
        viewport,
        scheme,
        layout,
    }
}

fn with(mut answers: Vec<String>, more: &[&str]) -> Vec<String> {
    answers.extend(more.iter().map(|answer| (*answer).to_owned()));
    answers
}

fn shot(id: u32) -> String {
    format!(r#"{{"id":{id},"result":{{"data":"iVBORw0KGgo="}},"sessionId":"S"}}"#)
}

#[tokio::test]
async fn a_screen_view_loads_with_scripts_off_and_takes_its_frame() {
    let answers = with(loaded(r#"{"frameId":"F"}"#), &[&shot(9)]);
    let (result, commands) = run(
        request(
            Viewport::Desktop,
            ColorScheme::Dark,
            Layout::Frame { full_page: false },
        ),
        answers,
    )
    .await;
    assert_eq!(
        result.map_err(|error| error.to_string()),
        Ok(Picture {
            png: "iVBORw0KGgo=".into(),
            width: 1280,
            height: 800,
            cut: false
        })
    );
    let steps: Vec<_> = commands
        .iter()
        .map(|command| command["method"].clone())
        .collect();
    assert_eq!(
        steps,
        [
            "Target.createTarget",
            "Target.attachToTarget",
            "Page.enable",
            "Emulation.setScriptExecutionDisabled",
            "Emulation.setDeviceMetricsOverride",
            "Emulation.setEmulatedMedia",
            "Page.navigate",
            "Runtime.evaluate",
            "Page.captureScreenshot",
        ]
    );
    assert_eq!(
        commands[1]["params"],
        json!({"targetId": "T", "flatten": true})
    );
    assert!(
        commands[2..]
            .iter()
            .all(|command| command["sessionId"] == "S")
    );
    assert_eq!(commands[3]["params"], json!({"value": true}));
    assert_eq!(
        commands[4]["params"],
        json!({"width": 1280, "height": 800, "deviceScaleFactor": 1, "mobile": false})
    );
    assert_eq!(
        commands[5]["params"],
        json!({"features": [{"name": "prefers-color-scheme", "value": "dark"}]})
    );
    assert_eq!(commands[6]["params"], json!({"url": DOCUMENT}));
    assert_eq!(commands[7]["params"]["awaitPromise"], true);
    assert_eq!(
        commands[8]["params"],
        json!({"format": "png", "clip": {"x": 0, "y": 0, "width": 1280, "height": 800, "scale": 1}, "captureBeyondViewport": false})
    );
}

#[tokio::test]
async fn a_full_page_takes_the_content_height_from_the_frame_to_4000_pixels() {
    for (content, height, beyond, cut) in [
        (2600.4, 2601, true, false),
        (500.0, 844, false, false),
        (5000.0, 4000, true, true),
    ] {
        let metrics = format!(
            r#"{{"id":9,"result":{{"cssContentSize":{{"x":0,"y":0,"width":390,"height":{content}}}}},"sessionId":"S"}}"#
        );
        let answers = with(loaded(r#"{"frameId":"F"}"#), &[&metrics, &shot(10)]);
        let (result, commands) = run(
            request(
                Viewport::Mobile,
                ColorScheme::Light,
                Layout::Frame { full_page: true },
            ),
            answers,
        )
        .await;
        assert_eq!(
            result.map_err(|error| error.to_string()),
            Ok(Picture {
                png: "iVBORw0KGgo=".into(),
                width: 390,
                height,
                cut
            }),
            "{content}"
        );
        assert_eq!(commands[4]["params"]["width"], 390, "{content}");
        assert_eq!(commands[8]["method"], "Page.getLayoutMetrics", "{content}");
        assert_eq!(
            commands[9]["params"],
            json!({"format": "png", "clip": {"x": 0, "y": 0, "width": 390, "height": height, "scale": 1}, "captureBeyondViewport": beyond}),
            "{content}"
        );
    }
}

#[tokio::test]
async fn a_component_takes_its_content_box_rounded_outward_in_the_desktop_frame() {
    for (content, clip, beyond, cut) in [
        (
            r#"{"x":10.5,"y":20.25,"width":100.2,"height":50}"#,
            (10, 20, 101, 51),
            false,
            false,
        ),
        (
            r#"{"x":-20.5,"y":0,"width":100,"height":0.4}"#,
            (-21, 0, 101, 1),
            true,
            false,
        ),
        (
            r#"{"x":0,"y":0,"width":5000.5,"height":300}"#,
            (0, 0, 4000, 300),
            true,
            true,
        ),
        ("null", (0, 0, 1280, 800), false, false),
    ] {
        let evaluated = format!(
            r#"{{"id":9,"result":{{"result":{{"type":"object","value":{content}}}}},"sessionId":"S"}}"#
        );
        let answers = with(loaded(r#"{"frameId":"F"}"#), &[&evaluated, &shot(10)]);
        let (result, commands) = run(
            request(Viewport::Mobile, ColorScheme::Light, Layout::ContentBox),
            answers,
        )
        .await;
        let (x, y, width, height) = clip;
        assert_eq!(
            result.map_err(|error| error.to_string()),
            Ok(Picture {
                png: "iVBORw0KGgo=".into(),
                width,
                height,
                cut
            }),
            "{content}"
        );
        assert_eq!(
            commands[4]["params"],
            json!({"width": 1280, "height": 800, "deviceScaleFactor": 1, "mobile": false}),
            "{content}"
        );
        assert_eq!(commands[8]["params"]["returnByValue"], true, "{content}");
        assert_eq!(
            commands[9]["params"],
            json!({"format": "png", "clip": {"x": x, "y": y, "width": width, "height": height, "scale": 1}, "captureBeyondViewport": beyond}),
            "{content}"
        );
    }
}

#[tokio::test]
async fn a_failed_load_and_a_script_error_end_the_picture() {
    let (failed, _) = run(
        request(
            Viewport::Desktop,
            ColorScheme::Light,
            Layout::Frame { full_page: false },
        ),
        loaded(r#"{"frameId":"F","errorText":"net::ERR_CONNECTION_REFUSED"}"#),
    )
    .await;
    assert!(
        matches!(&failed, Err(CdpError::Load { error_text }) if error_text == "net::ERR_CONNECTION_REFUSED"),
        "{failed:?}"
    );
    let mut answers = loaded(r#"{"frameId":"F"}"#);
    answers[8] = r#"{"id":8,"result":{"result":{"type":"object","subtype":"error"},"exceptionDetails":{"text":"Uncaught","exception":{"description":"Error: fonts"}}},"sessionId":"S"}"#.into();
    let (thrown, _) = run(
        request(
            Viewport::Desktop,
            ColorScheme::Light,
            Layout::Frame { full_page: false },
        ),
        answers,
    )
    .await;
    assert!(
        matches!(&thrown, Err(CdpError::Failed { message }) if message == "Error: fonts"),
        "{thrown:?}"
    );
}

#[tokio::test]
async fn a_load_event_before_the_navigation_does_not_count() {
    let mut answers = loaded(r#"{"frameId":"F"}"#);
    let early = answers.remove(7);
    answers.insert(3, early);
    answers.truncate(8);
    let (result, commands) = run(
        request(
            Viewport::Desktop,
            ColorScheme::Light,
            Layout::Frame { full_page: false },
        ),
        answers,
    )
    .await;
    assert!(matches!(result, Err(CdpError::Closed)), "{result:?}");
    assert_eq!(commands.len(), 7);
}
