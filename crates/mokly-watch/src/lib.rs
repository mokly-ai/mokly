//! File observation, confined watch plans, and serial action batches.
#![warn(unreachable_pub)]
pub mod backend;
pub mod error;
pub mod event;
pub mod native;
mod native_attachment;
mod native_events;
mod native_scan;
pub mod observer;
mod pattern;
pub mod plan;
mod resolution_inputs;
mod shared_watch;

#[cfg(test)]
#[path = "_tests_/observer_tests.rs"]
mod observer_tests;
#[cfg(test)]
#[path = "_tests_/own_writes_tests.rs"]
mod own_writes_tests;
#[cfg(test)]
#[path = "_tests_/plan_links_tests.rs"]
mod plan_links_tests;
#[cfg(test)]
#[path = "_tests_/plan_moved_tests.rs"]
mod plan_moved_tests;
#[cfg(test)]
#[path = "_tests_/plan_template_ways_tests.rs"]
mod plan_template_ways_tests;

#[cfg(test)]
#[path = "_tests_/plan_templates_tests.rs"]
mod plan_templates_tests;
#[cfg(test)]
#[path = "_tests_/plan_tests.rs"]
mod plan_tests;

#[cfg(test)]
#[path = "_tests_/plan_reported_tests.rs"]
mod plan_reported_tests;

#[cfg(test)]
#[path = "_tests_/resolution_tests.rs"]
mod resolution_tests;
