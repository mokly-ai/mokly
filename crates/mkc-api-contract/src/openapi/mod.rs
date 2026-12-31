//! Rust-owned schemas and operation contracts for the platform HTTP API.

mod account;
mod agent_attachments;
mod agent_branch_list;
mod agent_branch_readers;
mod agent_file_diffs;
mod agent_logins;
mod agent_pull_requests;
mod agent_session_tabs;
mod agent_sessions;
pub(crate) mod aliases;
mod api_keys;
mod approvals;
mod billing;
pub(crate) mod bodies;
mod builds;
mod catalogue_access;
mod comments;
mod configuration;
mod connect;
mod connect_request;
mod deferred;
pub mod document;
mod enum_values;
pub(crate) mod error;
mod feedback;
mod github;
mod grants;
mod health;
mod live;
mod members;
mod metadata;
mod oauth;
pub mod operations;
pub(crate) mod pages;
mod parameter_schemas;
pub(crate) mod parameters;
mod projects;
mod publications;
mod publish_targets;
mod reason_data;
mod reasons;
mod responses;
pub(crate) mod scalars;
mod screen_grants;
mod session_cookie;
mod start_branches;
mod tagged;
mod threads;
mod uploads;
mod view_sandboxes;
mod workspaces;
pub mod writer;

#[cfg(test)]
#[path = "_tests_/agent_attachment_message_tests.rs"]
mod agent_attachment_message_tests;

#[cfg(test)]
#[path = "_tests_/agent_attachment_tests.rs"]
mod agent_attachment_tests;

#[cfg(test)]
#[path = "_tests_/feedback_tests.rs"]
mod feedback_tests;

#[cfg(test)]
#[path = "_tests_/shape_tests.rs"]
mod shape_tests;

#[cfg(test)]
#[path = "_tests_/thread_tests.rs"]
mod thread_tests;

#[cfg(test)]
#[path = "_tests_/tagged_tests.rs"]
mod tagged_tests;

#[cfg(test)]
#[path = "_tests_/nullable_tests.rs"]
mod nullable_tests;

#[cfg(test)]
#[path = "_tests_/support.rs"]
mod support;

#[cfg(test)]
#[path = "_tests_/document_tests.rs"]
mod document_tests;

#[cfg(test)]
#[path = "_tests_/oauth_tests.rs"]
mod oauth_tests;

#[cfg(test)]
#[path = "_tests_/validation_tests.rs"]
mod validation_tests;

#[cfg(test)]
#[path = "_tests_/required_tests.rs"]
mod required_tests;

#[cfg(test)]
#[path = "_tests_/request_tests.rs"]
mod request_tests;

#[cfg(test)]
#[path = "_tests_/build_tests.rs"]
mod build_tests;
