//! The minute passes over the sandbox records: the idle pause, the lost detection, the renewal
//! of the provider timeout and the meter.
//!
//! Every replica runs the passes. Each write locks the workspace row and the records again and
//! checks its condition, so that two replicas never act twice on one record.

mod idle;
mod lost;
mod meter;
mod renewal;
pub mod service;
