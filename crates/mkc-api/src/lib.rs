//! Platform HTTP API composition and typed service boundaries.

#![warn(unreachable_pub)]

mod action;
mod agent_logins;
mod agent_logins_dispatch;
pub mod agent_runners;
mod agent_session_error;
mod agent_sessions;
mod agent_sessions_dispatch;
mod agent_turns;
mod api_transaction;
pub mod application;
mod application_composition;
mod application_server;
mod application_shutdown;
mod billing;
mod billing_dispatch;
pub mod billing_providers;
mod billing_runtime;
mod billing_services;
pub mod branch_providers;
pub mod build_error;
pub mod build_providers;
mod build_runtime;
mod builds;
mod check_runtime;
mod configuration;
pub mod connect;
pub mod connect_error;
pub mod contract;
mod dispatch;
mod dispatch_outcome;
mod dispatch_request;
mod endpoints;
pub mod error;
pub mod error_data;
mod error_mapping;
mod github;
mod github_composition;
mod github_dispatch;
pub mod github_error;
mod github_grant;
pub mod github_providers;
mod github_runtime;
pub mod github_token_source;
mod github_worker;
mod health;
mod input;
mod live;
pub mod live_clock;
pub mod maintenance;
mod model_gateway;
mod oauth_dispatch;
mod oauth_form;
mod operation;
mod operation_policy;
mod pagination;
mod payload;
mod platform;
mod polling_loop;
mod preview_dispatch;
pub mod preview_seed;
mod project_input;
mod request_authorization;
mod request_body;
mod request_headers;
mod response;
mod route_contract;
mod route_scope;
mod router;
mod sandbox_runtime;
mod scoped_tokens;
mod secret_sealing;
mod session_titles;
pub mod sign_in_error;
mod store_work;
mod viewer;
mod views;
pub mod worker_intervals;

#[cfg(test)]
#[path = "_tests_/endpoint_fixture.rs"]
mod endpoint_fixture;
mod publication_views;
mod publishing;
mod publishing_storage;
mod upload;
mod upload_blob;
mod upload_blob_decode;
mod upload_complete;
pub mod upload_error;
mod upload_outcome;
mod upload_plan;
mod upload_stream;

#[cfg(test)]
#[path = "_tests_/entry_path_schema_tests.rs"]
mod entry_path_schema_tests;

#[cfg(test)]
#[path = "_tests_/error_samples.rs"]
mod error_samples;

#[cfg(test)]
#[path = "_tests_/error_tests.rs"]
mod error_tests;

#[cfg(test)]
#[path = "_tests_/severity_tests.rs"]
mod severity_tests;

#[cfg(test)]
#[path = "_tests_/cookie_tests.rs"]
mod cookie_tests;
