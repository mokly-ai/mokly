//! The public HTTP contract of the Mokly Cloud API: the route stubs, the request and response
//! types, the error reasons, and the writer of the OpenAPI document.

#![warn(unreachable_pub)]

pub mod agent_logins;
pub mod agent_session_error;
pub mod agent_sessions;
mod attachment_upload_error;
pub mod billing;
pub mod build_error;
pub mod builds;
pub mod comments;
pub mod configuration;
pub mod connect;
pub mod connect_error;
pub mod error;
pub mod error_data;
pub mod feedback;
mod feedback_error;
pub mod github;
pub mod github_error;
pub mod health;
pub mod input;
pub mod openapi;
pub mod operation;
mod operation_policy;
pub mod optional_configuration;
pub mod payload;
pub mod project_input;
pub mod publication_views;
mod route_scope;
pub mod sign_in_error;
pub mod thread_error;
pub mod threads;
pub mod upload;
pub mod upload_error;
pub mod upload_plan;
mod value_error;
pub mod viewer;
pub mod views;

#[cfg(any(test, feature = "test-support"))]
pub mod test_support;
