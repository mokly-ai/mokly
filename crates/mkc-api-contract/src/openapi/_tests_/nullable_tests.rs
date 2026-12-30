//! Serialized nulls remain required and descriptions do not change field types.

#![allow(clippy::unwrap_used)]

use chrono::{TimeZone, Utc};
use mkc_domain::ids::{OrganizationId, ProjectId, PublicationId};
use mkc_domain::publication::PublicationState;
use mkc_domain::values::{Plan, Role};
use mkc_mokly_contract::index_values::{ColorScheme, Viewport};
use serde_json::{json, to_value};
use utoipa::OpenApi;
use uuid::Uuid;

use crate::comments::anchor::{Anchor, AnchorPart};
use crate::comments::views::{Comment, CommentThread, CommentThreadState};
use crate::openapi::document::ApiDoc;
use crate::payload::Page;
use crate::viewer::views::{Branch, Changes, ChangesState, Publication, PullRequest, PullState};
use crate::views::workspaces::{InstallationState, WorkspaceView};

use super::support::validator;

#[test]
fn workspace_page_keeps_serialized_next_cursor_null_required() {
    let workspace = WorkspaceView {
        id: OrganizationId(Uuid::nil()),
        name: "Mokly".into(),
        slug: "mokly".parse().unwrap(),
        role: Role::Owner,
        plan: Plan::Free,
        github_installation_state: InstallationState::Absent,
        version: 1,
    };
    let value = to_value(Page {
        items: vec![workspace],
        next_cursor: None,
    })
    .unwrap();
    let components = to_value(ApiDoc::openapi().components.unwrap()).unwrap();
    let mut schema = components["schemas"].get("Page_Workspace").unwrap().clone();
    schema["components"] = components;
    let validator = jsonschema::validator_for(&schema).unwrap();
    assert!(validator.is_valid(&value), "{value}");
    assert_eq!(value["nextCursor"], json!(null));
    let mut absent = value.clone();
    absent.as_object_mut().unwrap().remove("nextCursor");
    assert!(!validator.is_valid(&absent));
    let mut unknown = value;
    unknown["items"][0]["extra"] = json!(true);
    assert!(!validator.is_valid(&unknown));
}

#[test]
fn publication_nullable_fields_accept_null_and_reject_omission() {
    let publication = Publication {
        id: PublicationId(Uuid::nil()),
        project_id: ProjectId(Uuid::nil()),
        build_id: None,
        branch: None,
        head_sha: None,
        published_at: Utc.timestamp_opt(0, 0).unwrap(),
        state: PublicationState::Uploading,
        failure_code: None,
        catalogue_url: None,
        review_id: None,
        changes: Changes {
            state: ChangesState::Unavailable,
            added: None,
            changed: None,
            removed: None,
        },
        pull_request: None,
    };
    let value = to_value(publication).unwrap();
    let validator = validator::<Publication>();
    assert!(validator.is_valid(&value), "{value}");
    for name in [
        "buildId",
        "branch",
        "headSha",
        "failureCode",
        "catalogueUrl",
        "reviewId",
        "pullRequest",
    ] {
        let mut absent = value.clone();
        absent.as_object_mut().unwrap().remove(name);
        assert!(!validator.is_valid(&absent), "{name}");
    }
}

#[test]
fn reference_heads_accept_null_and_reject_omission() {
    let branch = Branch {
        name: "main".into(),
        head_sha: None,
        latest_publication_id: None,
        newest_publication: None,
        newest_build: None,
        updated_at: Utc.timestamp_opt(0, 0).unwrap(),
    };
    let pull = PullRequest {
        number: 1,
        title: "A pull request".into(),
        author: None,
        branch: "topic".into(),
        head_sha: None,
        fork: false,
        state: PullState::Open,
        url: "https://github.com/example/project/pull/1".into(),
        latest_publication_id: None,
        newest_publication: None,
        newest_build: None,
    };
    for (mut value, validator) in [
        (to_value(branch).unwrap(), validator::<Branch>()),
        (to_value(pull).unwrap(), validator::<PullRequest>()),
    ] {
        assert_eq!(value.get("headSha"), Some(&json!(null)));
        assert!(validator.is_valid(&value), "{value}");
        value.as_object_mut().unwrap().remove("headSha");
        assert!(!validator.is_valid(&value));
    }
}

#[test]
fn a_branch_thread_serializes_its_null_pull_request_and_commit() {
    let now = Utc.timestamp_opt(0, 0).unwrap();
    let thread = CommentThread {
        id: Uuid::nil(),
        branch: "main".into(),
        pull_request: None,
        anchor: Anchor {
            commit: "a".repeat(40),
            screen_path: "app/home".parse().unwrap(),
            step_index: None,
            viewport: Viewport::Desktop,
            color_scheme: ColorScheme::Light,
            part: AnchorPart::Screen {},
        },
        state: CommentThreadState::Open,
        read_only: None,
        version: 1,
        author_id: None,
        author_name: None,
        comments: vec![Comment {
            id: Uuid::nil(),
            author_id: None,
            author_name: None,
            body: "Looks good".into(),
            created_at: now,
            updated_at: now,
            deleted: false,
            version: 1,
            can_edit: false,
            can_delete: false,
        }],
        can_reply: false,
        can_resolve: false,
    };
    let mut value = to_value(thread).unwrap();
    let validator = validator::<CommentThread>();
    assert_eq!(value.get("pullRequest"), Some(&json!(null)));
    assert_eq!(value["anchor"]["commit"], json!("a".repeat(40)));
    assert!(validator.is_valid(&value), "{value}");
    value.as_object_mut().unwrap().remove("pullRequest");
    assert!(!validator.is_valid(&value));
}

#[test]
fn deleted_comments_and_comments_of_gone_accounts_serialize_null_authors() {
    let validator = validator::<Comment>();
    for (deleted, body) in [(true, ""), (false, "Still visible")] {
        let created_at = Utc.timestamp_opt(0, 0).unwrap();
        let comment = Comment {
            id: Uuid::nil(),
            author_id: None,
            author_name: None,
            body: body.into(),
            created_at,
            updated_at: created_at,
            deleted,
            version: 1,
            can_edit: false,
            can_delete: false,
        };
        let value = to_value(comment).unwrap();
        assert_eq!(value.get("authorId"), Some(&json!(null)), "{value}");
        assert_eq!(value.get("authorName"), Some(&json!(null)), "{value}");
        assert_eq!(value["updatedAt"], "1970-01-01T00:00:00Z");
        assert!(validator.is_valid(&value), "{value}");
    }
}
