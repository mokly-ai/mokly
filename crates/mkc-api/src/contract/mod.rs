//! Rust-owned schemas and operation contracts for the platform HTTP API.

mod account;
mod agent_branch_list;
mod agent_branch_names;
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
pub(crate) mod deferred;
pub mod document;
mod enum_values;
pub(crate) mod error;
mod github;
mod grants;
mod health;
mod live;
mod members;
mod metadata;
mod oauth;
pub(crate) mod operations;
pub(crate) mod pages;
mod parameter_schemas;
mod parameters;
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
mod uploads;
mod workspaces;

#[cfg(test)]
#[path = "_tests_/shape_tests.rs"]
mod shape_tests;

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
#[path = "_tests_/response_validation.rs"]
pub(crate) mod response_validation;

#[cfg(test)]
#[path = "_tests_/validation_tests.rs"]
mod validation_tests;

#[cfg(test)]
#[path = "_tests_/required_tests.rs"]
mod required_tests;

#[cfg(test)]
#[path = "_tests_/response_capture.rs"]
pub(crate) mod response_capture;

#[cfg(test)]
#[path = "_tests_/request_tests.rs"]
mod request_tests;

#[cfg(test)]
#[path = "_tests_/route_fixture.rs"]
pub(crate) mod route_fixture;

#[cfg(test)]
#[path = "_tests_/build_tests.rs"]
mod build_tests;
