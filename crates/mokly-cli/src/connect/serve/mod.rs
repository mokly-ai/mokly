//! Select, start, and supervise the checkout's local serve process.

pub mod launch;
pub mod select;

mod diagnostics;
mod process;
mod report;
pub(crate) mod supervisor;
