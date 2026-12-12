//! Billing policy, lifecycle, verification, and worker services.

#![warn(unreachable_pub)]

pub mod agent_usage;
mod database_entitlements;
pub mod entitlements;
pub mod error;
pub mod lifecycle;
pub mod overage_closing;
pub mod overage_price;
pub mod overage_verification;
pub mod overage_worker;
pub mod prices;
pub mod recovery;
mod retry;
pub mod seats;
mod subscription_period;
pub mod worker;

#[cfg(test)]
#[path = "_tests_/mod.rs"]
mod tests;
