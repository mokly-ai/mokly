//! Validation of comment text and optimistic versions on command bodies.

#![allow(clippy::unwrap_used)]

use mkc_mokly_contract::index_values::{ColorScheme, Viewport};

use crate::agent_sessions::view_sandbox::ViewSandboxReference;
use crate::comments::anchor::{Anchor, AnchorPart};
use crate::comments::input::{
    CreateCommentThread, DeleteComment, Reply, ResolveCommentThread, UpdateComment,
};
use crate::comments::views::CommentThreadState;
use crate::error::{ApiError, Result};

#[test]
fn comment_commands_accept_only_the_documented_trimmed_body_lengths() {
    let anchor = Anchor {
        commit: "c".repeat(40),
        screen_path: "main/Card".parse().unwrap(),
        step_index: None,
        viewport: Viewport::Desktop,
        color_scheme: ColorScheme::Dark,
        part: AnchorPart::Screen {},
    };
    for (length, valid) in [(0, false), (1, true), (5000, true), (5001, false)] {
        let body = format!("\u{2003}{}\n", "é".repeat(length));
        for (command, result) in [
            (
                "create",
                CreateCommentThread {
                    reference: ViewSandboxReference::Branch {
                        name: "main".into(),
                    },
                    anchor: anchor.clone(),
                    body: body.clone(),
                }
                .validate(),
            ),
            ("reply", Reply { body: body.clone() }.validate()),
            ("edit", UpdateComment { body, version: 1 }.validate()),
        ] {
            assert_validation(result, valid, &format!("{command}, length {length}"));
        }
    }
}

#[test]
fn versioned_commands_accept_only_positive_safe_versions() {
    for (version, valid) in [
        (0, false),
        (1, true),
        (9_007_199_254_740_991, true),
        (9_007_199_254_740_992, false),
    ] {
        for (command, result) in [
            ("delete", DeleteComment { version }.validate()),
            (
                "resolve",
                ResolveCommentThread {
                    state: CommentThreadState::Resolved,
                    version,
                }
                .validate(),
            ),
            (
                "edit",
                UpdateComment {
                    body: "Fixed".into(),
                    version,
                }
                .validate(),
            ),
        ] {
            assert_validation(result, valid, &format!("{command}, version {version}"));
        }
    }
}

fn assert_validation(result: Result<()>, valid: bool, case: &str) {
    let actual = result.map_err(|error| matches!(error, ApiError::ValidationFailed));
    assert_eq!(actual, if valid { Ok(()) } else { Err(true) }, "{case}");
}
