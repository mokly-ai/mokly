//! Remote verification contracts, orchestration and operating-system adapters.
//!
//! The library exports the executor gate ([`gate::Gate`]), the command type of
//! a plan ([`plan::RunCommand`]), and the error contract ([`error`]).

pub(crate) mod availability;
mod base;
mod cleanup;
pub(crate) mod clients;
pub mod contracts;
pub mod error;
pub mod gate;
pub(crate) mod git_identity;
pub(crate) mod identity;
pub(crate) mod logs;
mod parse;
mod phases;
pub mod plan;
mod policy;
mod preparation;
pub(crate) mod process;
pub(crate) mod reporting;
pub(crate) mod runner;
pub(crate) mod runtime;
pub(crate) mod scripts;
pub(crate) mod snapshot;
mod suites;
mod verdict;

#[cfg(test)]
#[path = "_tests_/adapter_support.rs"]
mod adapter_support;

#[cfg(test)]
#[path = "_tests_/git_adapter_support.rs"]
mod git_adapter_support;

#[cfg(test)]
#[path = "_tests_/git_test_runner.rs"]
mod git_test_runner;
