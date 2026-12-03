//! Durable build attempts, lease ownership and bounded process concurrency.

mod claim;
mod control;
mod execution;
mod finalize;
mod lease;
mod outcome;
mod reason;
pub mod service;
mod shutdown;
mod sink;
