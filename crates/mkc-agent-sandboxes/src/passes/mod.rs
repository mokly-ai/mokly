//! The minute passes over the sandbox records: the idle pause, the lost detection, the renewal
//! of the provider timeout and the meter.
//!
//! Every replica runs the passes. A pause, an end or a charge locks the workspace row and the
//! records again and checks its condition first, in the lock order of
//! [`mkc_store_interface::agent_sandboxes`], so two replicas never pause or end one record twice
//! or charge one part of an interval twice. Two replicas can renew one sandbox's timeout in the
//! same minute, which does no harm, because a renewal never moves the renewal time back.

mod idle;
mod lost;
mod meter;
mod renewal;
pub mod service;
