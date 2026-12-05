//! Select, start, and supervise the checkout's local serve process.

pub mod launch;
pub mod select;

mod process;
mod report;
pub(super) mod supervisor;
