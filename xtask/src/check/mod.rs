//! Complete and independently selectable verification suites.
//!
//! The library exports the shard type ([`request::Shard`]), the suite steps and
//! their runner ([`steps`]), and the list of the public cloud crates
//! ([`cloud_crates::PUBLIC_CLOUD_CRATES`]).

mod cloud_commands;
pub mod cloud_crates;
mod cloud_shards;
mod commands;
pub(crate) mod native_scope;
pub mod request;
pub(crate) mod runner;
mod rust_commands;
mod rust_partition;
mod rust_targets;
mod rust_weights;
pub mod steps;
pub(crate) mod tasks;

#[cfg(test)]
#[path = "_tests_/check_tests.rs"]
mod check_tests;
#[cfg(test)]
#[path = "_tests_/dependency_audit_tests.rs"]
mod dependency_audit_tests;
#[cfg(test)]
#[path = "_tests_/repository_tests.rs"]
mod repository_tests;

#[cfg(test)]
#[path = "_tests_/native_tests.rs"]
mod native_tests;

#[cfg(test)]
#[path = "_tests_/native_scope_tests.rs"]
mod native_scope_tests;

#[cfg(test)]
#[path = "_tests_/rust_shard_tests.rs"]
mod rust_shard_tests;

#[cfg(test)]
#[path = "_tests_/rust_partition_tests.rs"]
mod rust_partition_tests;

#[cfg(test)]
#[path = "_tests_/rust_weights_tests.rs"]
mod rust_weights_tests;

#[cfg(test)]
#[path = "_tests_/cloud_tests.rs"]
mod cloud_tests;

#[cfg(test)]
#[path = "_tests_/cloud_shard_tests.rs"]
mod cloud_shard_tests;

#[cfg(test)]
#[path = "_tests_/ported_stage_tests.rs"]
mod ported_stage_tests;

#[cfg(test)]
#[path = "_tests_/shard_tests.rs"]
mod shard_tests;
