//! The build errors text bounds and omission hints.

#![allow(clippy::unwrap_used)]

use serde_json::{Value, json};

use super::build_error_answers_tests::json_text;

const ERRORS_HINT: &str = "Fix the errors of this answer, then call build_errors again.";
const PENDING_HINT: &str =
    "More views wait for their first render. Call build_errors again to wait for them.";
const STRICT_BUILD_HINT: &str = "The first error of serve does not fit in this answer. To check the catalogue, run npx mokly build --strict --no-changes --out {folder}, with a folder that Git ignores.";

fn diagnostic(text: &str) -> Value {
    json!({"code": "build-invalid", "text": text})
}

fn failed(path: &str, diagnostics: &[Value]) -> Value {
    json!({"path": path, "colorScheme": "light", "diagnostics": diagnostics})
}

fn pending(path: &str) -> Value {
    json!({"path": path, "colorScheme": "light"})
}

#[tokio::test(start_paused = true)]
async fn long_diagnostics_are_cut_and_the_answer_keeps_later_diagnostics_and_views() {
    let long = diagnostic(&"é".repeat(56_000));
    let later = diagnostic("Bad anchor");
    let guide = failed("guide", &[diagnostic("Bad guide")]);
    let home = pending("home");
    let (text, answer) = json_text(json!({
        "rebuild": {"number": 3, "state": "failed"},
        "failedRebuild": {"number": 3, "diagnostics": [&long, &later]},
        "failedViews": [failed("shop/cart", &[long, later.clone()]), &guide],
        "pendingViews": [&home]
    }))
    .await;

    assert_eq!(answer.get("omitted"), None);
    assert_eq!(answer.get("hint"), None);
    assert!(text.chars().count() <= 50_000);
    for diagnostics in [
        &answer["failedRebuild"]["diagnostics"],
        &answer["failedViews"][0]["diagnostics"],
    ] {
        assert_eq!(diagnostics.as_array().map(Vec::len), Some(2));
        assert_eq!(diagnostics[0]["code"], "build-invalid");
        let shown = diagnostics[0]["text"].as_str().unwrap();
        assert_eq!(shown.chars().count(), 8_000);
        let kept = shown.strip_suffix(" … 48024 more characters");
        assert_eq!(kept.map(|prefix| prefix.chars().count()), Some(7_976));
        assert!(kept.unwrap().chars().all(|character| character == 'é'));
        assert_eq!(diagnostics[1], later);
    }
    assert_eq!(answer["failedViews"][1], guide);
    assert_eq!(answer["pendingViews"], json!([home]));
}

#[tokio::test(start_paused = true)]
async fn an_oversized_first_failed_view_uses_the_strict_build_hint_without_a_kept_error() {
    let views = [
        failed(&"x".repeat(45_000), &[diagnostic(&"é".repeat(8_000))]),
        failed("guide", &[diagnostic("Bad guide")]),
        failed("shop/cart", &[diagnostic("Bad cart")]),
    ];
    let earlier = json!({"number": 3, "diagnostics": [diagnostic("Bad rebuild")]});
    for (failed_rebuild, hint) in [(None, STRICT_BUILD_HINT), (Some(earlier), ERRORS_HINT)] {
        let (text, answer) = json_text(json!({
            "failedRebuild": failed_rebuild,
            "failedViews": views,
            "pendingViews": [pending("home")]
        }))
        .await;

        assert!(text.chars().count() <= 50_000);
        assert_eq!(answer["omitted"], 4);
        assert_eq!(answer["failedViews"], json!([]));
        assert_eq!(answer["pendingViews"], json!([]));
        assert_eq!(answer.get("failedRebuild"), failed_rebuild.as_ref());
        assert_eq!(answer["hint"], hint);
    }
}

#[tokio::test(start_paused = true)]
async fn a_large_answer_keeps_whole_diagnostics_then_failed_and_pending_views() {
    let large = "é".repeat(28_000);
    let short = "short";
    for (group, diagnostics, failed_views, pending_views, kept, hint) in [
        (
            "diagnostics",
            vec![diagnostic(&"é".repeat(8_000)); 7],
            vec![failed(short, &[])],
            vec![pending(short)],
            (6, 0, 0),
            ERRORS_HINT,
        ),
        (
            "failed views",
            vec![diagnostic(short)],
            vec![failed(&large, &[]), failed(&large, &[])],
            vec![pending(short)],
            (1, 1, 0),
            ERRORS_HINT,
        ),
        (
            "pending views",
            vec![diagnostic(short)],
            vec![failed(short, &[])],
            vec![pending(&large), pending(&large)],
            (1, 1, 1),
            PENDING_HINT,
        ),
    ] {
        let (text, answer) = json_text(json!({
            "failedRebuild": {"number": 3, "diagnostics": diagnostics},
            "failedViews": failed_views,
            "pendingViews": pending_views
        }))
        .await;
        let (kept_diagnostics, kept_failed, kept_pending) = kept;
        let omitted = diagnostics.len() + failed_views.len() + pending_views.len()
            - kept_diagnostics
            - kept_failed
            - kept_pending;
        assert!(
            text.chars().count() <= 50_000,
            "{group}: {} characters",
            text.chars().count()
        );
        assert_eq!(answer["omitted"], omitted, "{group}");
        assert_eq!(answer["hint"], hint, "{group}");
        assert_eq!(answer["failedRebuild"]["number"], 3, "{group}");
        assert_eq!(
            answer["failedRebuild"]["diagnostics"],
            json!(diagnostics[..kept_diagnostics]),
            "{group}"
        );
        assert_eq!(
            answer["failedViews"],
            json!(failed_views[..kept_failed]),
            "{group}"
        );
        assert_eq!(
            answer["pendingViews"],
            json!(pending_views[..kept_pending]),
            "{group}"
        );
    }
}

#[tokio::test(start_paused = true)]
async fn the_pending_views_hint_must_fit_with_all_reported_errors() {
    let small = failed("small", &[]);
    let (text, answer) = json_text(json!({
        "failedViews": [&small, failed(&"x".repeat(49_740), &[])],
        "pendingViews": [pending(&"y".repeat(300))]
    }))
    .await;
    assert!(text.chars().count() <= 50_000);
    assert_eq!(answer["omitted"], 2);
    assert_eq!(answer["hint"], ERRORS_HINT);
    assert_eq!(answer["failedViews"], json!([small]));
    assert_eq!(answer["pendingViews"], json!([]));
}
