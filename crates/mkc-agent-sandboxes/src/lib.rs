//! The lifecycle worker of the branch sandboxes of agent branches.
//!
//! The worker runs the provider jobs of the sandbox records: create, resume, pause and
//! destroy. It runs the minute passes: the idle pause, the lost detection, the renewal of the
//! provider timeout and the meter. It also runs the reconciler of the provider inventory. The
//! API composes it from its store, its runtime, the provider of `mkc-branch-sandbox`, its GitHub
//! tokens, its connect codes and its entitlements.

#![warn(unreachable_pub)]

pub mod clock;
pub mod codes;
pub mod error;
pub mod jobs;
pub mod passes;
pub mod reconciler;
pub mod turns;
pub mod worker;

mod records;
mod store;
mod timing;
