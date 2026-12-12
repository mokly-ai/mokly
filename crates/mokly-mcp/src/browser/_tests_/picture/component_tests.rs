//! A component: measured in the desktop frame, then laid out again at the
//! frame that the viewer gives its content box.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use mokly_model::axes::ColorScheme;
use serde_json::json;

use crate::browser::capture::{Frame, Layout, Picture};

use super::support::{done, evaluated, loaded, methods, request, run, shot, with};

/// The steps up to the fonts of the first layout, and the measurement.
const MEASURED: [&str; 9] = [
    "Target.createTarget",
    "Target.attachToTarget",
    "Page.enable",
    "Emulation.setScriptExecutionDisabled",
    "Emulation.setDeviceMetricsOverride",
    "Emulation.setEmulatedMedia",
    "Page.navigate",
    "Runtime.evaluate",
    "Runtime.evaluate",
];

#[tokio::test]
async fn a_component_lays_out_again_at_twice_the_offset_of_its_content_box_plus_its_size() {
    for (content, width, height, cut) in [
        (r#"{"x":24,"y":24,"width":100,"height":40}"#, 148, 88, false),
        (
            r#"{"x":0,"y":0,"width":147.73,"height":86}"#,
            148,
            86,
            false,
        ),
        (
            r#"{"x":-20.5,"y":0,"width":100,"height":0.4}"#,
            59,
            1,
            false,
        ),
        (
            r#"{"x":0,"y":0,"width":5000.5,"height":300}"#,
            4000,
            300,
            true,
        ),
    ] {
        let answers = with(
            loaded(r#"{"frameId":"F"}"#),
            &[
                &evaluated(9, content),
                &done(10),
                &evaluated(11, "true"),
                &shot(12),
            ],
        );
        let (result, commands) = run(
            request(Frame::Desktop, ColorScheme::Light, Layout::Component),
            answers,
        )
        .await;
        let mut steps = MEASURED.to_vec();
        steps.extend([
            "Emulation.setDeviceMetricsOverride",
            "Runtime.evaluate",
            "Page.captureScreenshot",
        ]);
        assert_eq!(methods(&commands), steps, "{content}");
        assert_eq!(
            result.map_err(|error| error.to_string()),
            Ok(Picture {
                png: "iVBORw0KGgo=".into(),
                width,
                height,
                cut,
                serve_only: false,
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
            json!({"width": width, "height": height, "deviceScaleFactor": 1, "mobile": false}),
            "{content}"
        );
        assert_eq!(commands[10]["params"]["awaitPromise"], true, "{content}");
        assert_eq!(
            commands[11]["params"],
            json!({"format": "png", "clip": {"x": 0, "y": 0, "width": width, "height": height, "scale": 1}, "captureBeyondViewport": false}),
            "{content}"
        );
    }
}

#[tokio::test]
async fn a_component_without_a_content_box_takes_the_desktop_frame() {
    let answers = with(
        loaded(r#"{"frameId":"F"}"#),
        &[&evaluated(9, "null"), &shot(10)],
    );
    let (result, commands) = run(
        request(Frame::Desktop, ColorScheme::Dark, Layout::Component),
        answers,
    )
    .await;
    let mut steps = MEASURED.to_vec();
    steps.push("Page.captureScreenshot");
    assert_eq!(methods(&commands), steps);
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
        commands[9]["params"],
        json!({"format": "png", "clip": {"x": 0, "y": 0, "width": 1280, "height": 800, "scale": 1}, "captureBeyondViewport": false})
    );
}
