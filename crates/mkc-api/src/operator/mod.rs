//! The operator reads: every tenant's accounts and workspaces, for the operators of the
//! environment only. The dispatcher admits the caller through `operator_access` before
//! it parses the input of a read.

pub(crate) mod input;
mod projection;
pub(crate) mod service;
pub(crate) mod user_views;
pub(crate) mod workspace_views;
