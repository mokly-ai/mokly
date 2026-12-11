//! A screen, a page and a document in the frame of the viewer: the steps of
//! the picture, the size of each frame, the full page, and each failure.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use mokly_model::axes::ColorScheme;
use serde_json::json;

use crate::browser::capture::{Frame, Layout, Picture};
use crate::browser::cdp::CdpError;

use super::support::{DOCUMENT, loaded, methods, request, run, shot, status, with};

const FRAMED: Layout = Layout::Frame { full_page: false };

#[tokio::test]
async fn a_screen_view_loads_with_scripts_off_and_takes_its_frame() {
    let answers = with(loaded(r#"{"frameId":"F"}"#), &[&shot(9)]);
    let (result, commands) = run(request(Frame::Desktop, ColorScheme::Dark, FRAMED), answers).await;
    assert_eq!(
        result.map_err(|error| error.to_string()),
        Ok(Picture {
            png: "iVBORw0KGgo=".into(),
            width: 1280,
            height: 800,
            cut: false,
            serve_only: false,
        })
    );
    assert_eq!(
        methods(&commands),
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
async fn each_frame_lays_out_at_its_size_in_the_viewer() {
    for (frame, width, height) in [
        (Frame::Mobile, 390, 844),
        (Frame::Desktop, 1280, 800),
        (Frame::Reading, 760, 800),
    ] {
        let answers = with(loaded(r#"{"frameId":"F"}"#), &[&shot(9)]);
        let (result, commands) = run(request(frame, ColorScheme::Light, FRAMED), answers).await;
        assert_eq!(
            result.map_err(|error| error.to_string()),
            Ok(Picture {
                png: "iVBORw0KGgo=".into(),
                width,
                height,
                cut: false,
                serve_only: false,
            }),
            "{frame:?}"
        );
        assert_eq!(
            commands[4]["params"],
            json!({"width": width, "height": height, "deviceScaleFactor": 1, "mobile": false}),
            "{frame:?}"
        );
    }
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
                Frame::Mobile,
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
                cut,
                serve_only: false,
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
async fn a_failed_load_and_a_script_error_end_the_picture() {
    let (failed, _) = run(
        request(Frame::Desktop, ColorScheme::Light, FRAMED),
        loaded(r#"{"frameId":"F","errorText":"net::ERR_CONNECTION_REFUSED"}"#),
    )
    .await;
    assert!(
        matches!(&failed, Err(CdpError::Load { error_text }) if error_text == "net::ERR_CONNECTION_REFUSED"),
        "{failed:?}"
    );
    let mut answers = loaded(r#"{"frameId":"F"}"#);
    answers[8] = r#"{"id":8,"result":{"result":{"type":"object","subtype":"error"},"exceptionDetails":{"text":"Uncaught","exception":{"description":"Error: fonts"}}},"sessionId":"S"}"#.into();
    let (thrown, _) = run(request(Frame::Desktop, ColorScheme::Light, FRAMED), answers).await;
    assert!(
        matches!(&thrown, Err(CdpError::Failed { message }) if message == "Error: fonts"),
        "{thrown:?}"
    );
}

#[tokio::test]
async fn an_error_status_of_the_document_ends_the_picture_and_an_unknown_status_does_not() {
    let mut answers = loaded(r#"{"frameId":"F"}"#);
    answers[8] = status(404);
    let (refused, commands) =
        run(request(Frame::Desktop, ColorScheme::Light, FRAMED), answers).await;
    assert!(
        matches!(refused, Err(CdpError::Status { status: 404 })),
        "{refused:?}"
    );
    assert_eq!(commands.len(), 8);
    // A browser that does not give the status, such as a Chromium before
    // version 109, gives 0.
    let mut answers = with(loaded(r#"{"frameId":"F"}"#), &[&shot(9)]);
    answers[8] = status(0);
    let (unknown, _) = run(request(Frame::Desktop, ColorScheme::Light, FRAMED), answers).await;
    assert_eq!(
        unknown
            .map(|picture| (picture.width, picture.height))
            .map_err(|error| error.to_string()),
        Ok((1280, 800))
    );
}

#[tokio::test]
async fn a_load_event_before_the_navigation_does_not_count() {
    let mut answers = loaded(r#"{"frameId":"F"}"#);
    let early = answers.remove(7);
    answers.insert(3, early);
    answers.truncate(8);
    let (result, commands) =
        run(request(Frame::Desktop, ColorScheme::Light, FRAMED), answers).await;
    assert!(matches!(result, Err(CdpError::Closed)), "{result:?}");
    assert_eq!(commands.len(), 7);
}
