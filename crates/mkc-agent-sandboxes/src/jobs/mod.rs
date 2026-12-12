//! The provider jobs of the sandbox records: create, resume, pause and destroy.
//!
//! A record holds at most one job, with a job ID. Any replica can claim a due job with a lease.
//! A job writes only while its ID is still the record's job, and it stops at once when a write
//! finds another job. Every job is re-entrant: a new claim continues from the record's state.

mod access;
mod claims;
mod clone;
mod create;
mod lease;
mod resume;
mod run;
pub mod service;
mod stop;
mod task;
mod token;
