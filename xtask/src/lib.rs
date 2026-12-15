//! The public task runner of the repository, and the library that the private
//! task runner of Mokly Cloud builds on.
//!
//! The library exports the command boundary ([`command`]), the suite steps and
//! the shard type ([`check`]), the policy environment, the diagnostics, and the
//! shared readers of the pin table, the public path list, and the API reasons
//! ([`policy`]), the executor modes ([`executor`]), the remote runner with a
//! caller's plan and Testbox workflow ([`remote`]), and the error contract
//! ([`error`]). The README of the crate describes each part.

#![warn(unreachable_pub)]

mod application;
mod artifacts;
pub mod check;
mod child_environment;
pub mod cli;
pub mod command;
pub mod error;
pub mod executor;
pub mod policy;
pub mod remote;
mod rust_file_length;

#[cfg(test)]
#[path = "_tests_/boundary_mocks_tests.rs"]
mod boundary_mocks_tests;
