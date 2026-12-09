//! Provider-neutral operations on the sandbox of one agent branch.
//!
//! The worker of the API calls [`provider::BranchSandboxProvider`]; the
//! composition root builds it as [`sandbox::SandboxBranchProvider`] over the
//! `sandbox-interface` capabilities of one backend.

#![warn(unreachable_pub)]

pub mod error;
pub mod outcome;
pub mod provider;
pub mod request;
pub mod sandbox;

mod checkout;
mod connect;
mod failure;
mod install;
mod lifecycle;
mod paths;
mod process;
