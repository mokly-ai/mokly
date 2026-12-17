//! Real binary coverage for local hosting over standard input and output.

#![cfg(unix)]
#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

#[path = "process_support/checkout.rs"]
mod checkout_fixture;
#[path = "host/full_output_tests.rs"]
mod full_output_tests;
#[cfg(target_os = "linux")]
#[path = "connect/linux_processes.rs"]
mod linux_processes;
#[path = "host/nonblocking_streams_tests.rs"]
mod nonblocking_streams_tests;
#[path = "host/process_fixture.rs"]
mod process_fixture;
#[path = "host/process_tests.rs"]
mod process_tests;
