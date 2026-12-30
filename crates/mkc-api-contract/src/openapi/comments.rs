//! Comments operation contracts.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use utoipa::OpenApi;

use crate::comments::input::{
    CreateCommentThread, DeleteComment, Reply, ResolveCommentThread, UpdateComment,
};
use crate::comments::query::CommentThreadQuery;
use crate::comments::views::{Comment, CommentThread};
use crate::payload::Page;

use super::parameters::{Csrf, Idempotency, Origin};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(
    list_comment_threads,
    create_comment_thread,
    get_comment_thread,
    resolve_comment_thread,
    reply_to_comment_thread,
    edit_comment,
    delete_comment
))]
pub(super) struct Doc;

#[utoipa::path(
    get,
    path = "/v1/projects/{projectId}/comment-threads",
    operation_id = "listCommentThreads",
    tag = "Review",
    summary = "List the threads in the scope of a branch or pull request.",
    description = "Supply exactly one of `branch` and `pullRequest`. Requires project member access. A bearer also needs `reviews:read`. Returns full threads with comments, newest first by the time of the first comment. The thread ID breaks ties.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        CommentThreadQuery,
    ),
    responses(
        (status = 200, description = "Page of threads with their comments.", body = Page<CommentThread>, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn list_comment_threads() {}

#[utoipa::path(
    post,
    path = "/v1/projects/{projectId}/comment-threads",
    operation_id = "createCommentThread",
    tag = "Review",
    summary = "Start a thread on a screen or part of a screen.",
    description = "Requires project member access. A bearer also needs `reviews:write`. The key is unique in the project for this author and operation. A retry returns the current thread, even with a different body. This includes a thread whose first comment is a tombstone. Deleting the thread releases its key. A later request with that key creates a thread.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        Csrf, Origin,
        Idempotency,
    ),
    request_body(content = CreateCommentThread, content_type = "application/json"),
    responses(
        (status = 201, description = "New thread or current thread for the retry key.", body = CommentThread, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::INVALID_ANCHOR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::REVIEW_CLOSED,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn create_comment_thread() {}

#[utoipa::path(
    get,
    path = "/v1/comment-threads/{threadId}",
    operation_id = "getCommentThread",
    tag = "Review",
    summary = "Read a thread with its original anchor and comments.",
    description = "Requires project member access. A bearer also needs `reviews:read`.",
    params(
        ("threadId" = String, Path, format = "uuid"),
    ),
    responses(
        (status = 200, description = "Current thread.", body = CommentThread, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn get_comment_thread() {}

#[utoipa::path(
    patch,
    path = "/v1/comment-threads/{threadId}",
    operation_id = "resolveCommentThread",
    tag = "Review",
    summary = "Resolve or reopen a thread.",
    description = "Requires project member access and a writable thread. The thread author or a project administrator can resolve or reopen it. A bearer also needs `reviews:write`. Send the latest thread version. Sending the current state and version returns the current thread.",
    params(
        ("threadId" = String, Path, format = "uuid"),
        Csrf, Origin,
    ),
    request_body(content = ResolveCommentThread, content_type = "application/json"),
    responses(
        (status = 200, description = "Thread in the requested state.", body = CommentThread, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::PERMISSION_DENIED,
        reasons::REVIEW_CLOSED,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
        reasons::VERSION_CONFLICT,
    ])))
)]
fn resolve_comment_thread() {}

#[utoipa::path(
    post,
    path = "/v1/comment-threads/{threadId}/comments",
    operation_id = "replyToCommentThread",
    tag = "Review",
    summary = "Add a reply to a thread.",
    description = "Requires project member access and a writable thread. A bearer also needs `reviews:write`. The key is unique in the project for this author and operation. A retry returns the current reply, even with a different body. Deleting the reply releases its key. A later request with that key creates a reply.",
    params(
        ("threadId" = String, Path, format = "uuid"),
        Csrf, Origin,
        Idempotency,
    ),
    request_body(content = Reply, content_type = "application/json"),
    responses(
        (status = 201, description = "New reply or current reply for the retry key.", body = Comment, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::REVIEW_CLOSED,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn reply_to_comment_thread() {}

#[utoipa::path(
    patch,
    path = "/v1/comments/{commentId}",
    operation_id = "editComment",
    tag = "Review",
    summary = "Edit the text of a comment.",
    description = "Requires project member access. The author can edit their comment on a writable thread. A bearer also needs `reviews:write`. Send the latest comment version.",
    params(
        ("commentId" = String, Path, format = "uuid"),
        Csrf, Origin,
    ),
    request_body(content = UpdateComment, content_type = "application/json"),
    responses(
        (status = 200, description = "Edited comment.", body = Comment, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::PERMISSION_DENIED,
        reasons::REVIEW_CLOSED,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
        reasons::VERSION_CONFLICT,
    ])))
)]
fn edit_comment() {}

#[utoipa::path(
    delete,
    path = "/v1/comments/{commentId}",
    operation_id = "deleteComment",
    tag = "Review",
    summary = "Delete a comment.",
    description = "Requires project member access. The author or a project administrator can delete a comment, also on a read-only thread. A bearer also needs `reviews:write`. Send the latest comment version. The first comment becomes a tombstone when replies remain. The thread goes when no comment with text remains.",
    params(
        ("commentId" = String, Path, format = "uuid"),
        Csrf, Origin,
    ),
    request_body(content = DeleteComment, content_type = "application/json"),
    responses(
        (status = 204, description = "Comment deleted."),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::PERMISSION_DENIED,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
        reasons::VERSION_CONFLICT,
    ])))
)]
fn delete_comment() {}
