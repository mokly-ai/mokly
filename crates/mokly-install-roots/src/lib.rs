//! The package roots of a Mokly configuration and the folders that an install
//! of its locked dependencies considers.
//!
//! Mokly selects its base install roots with this rule, and Mokly Cloud
//! selects the folders of its build and branch sandbox installs with it, so
//! both install the same folders for one configuration.

#![warn(unreachable_pub)]

pub mod configuration;
pub mod folders;
