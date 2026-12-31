//! Deterministic static catalogues and ownership-protected output transactions.
#![warn(unreachable_pub)]

pub mod error;
pub mod error_text;
pub mod file_read;
pub mod filesystem;
pub mod location;
mod stage_files;
pub mod stage_writer;
pub mod transaction;

mod ownership;
mod reservation;

pub mod assembly;
pub mod assembly_pass;
mod assembly_views;
pub mod changes;
mod comparison_deferred;
mod comparison_details;
mod comparison_embeds;
mod comparison_facts;
mod comparison_files;
mod comparison_output;
mod comparison_pass_files;
mod comparison_scratch;
mod comparison_usage;
mod detail_files;
pub mod frame_probe;
mod identity;
pub mod live_build;
pub mod live_compile;
pub mod live_document;
pub mod live_links;
pub mod live_warnings;

pub mod fingerprint;
mod fingerprint_evidence;
mod fingerprint_observation;
mod fingerprint_walk;

pub mod modules;

mod admission;

#[cfg(test)]
#[path = "_tests_/inventory_tests.rs"]
mod inventory_tests;

#[cfg(test)]
#[path = "_tests_/modules_tests.rs"]
mod modules_tests;

#[cfg(test)]
#[path = "_tests_/identity_tests.rs"]
mod identity_tests;

#[cfg(test)]
#[path = "_tests_/identity_support.rs"]
mod identity_support;

#[cfg(test)]
#[path = "_tests_/detail_files_tests.rs"]
mod detail_files_tests;

#[cfg(test)]
#[path = "_tests_/cleanup_tests.rs"]
mod cleanup_tests;

#[cfg(windows)]
mod windows_identity;

#[cfg(test)]
#[path = "_tests_/frame_probe_tests.rs"]
mod frame_probe_tests;

mod input_selection;

#[cfg(test)]
#[path = "_tests_/input_selection_tests.rs"]
mod input_selection_tests;

#[cfg(test)]
#[path = "_tests_/fingerprint_tests.rs"]
mod fingerprint_tests;

#[cfg(test)]
#[path = "_tests_/fingerprint_boundary_tests.rs"]
mod fingerprint_boundary_tests;

#[cfg(test)]
#[path = "_tests_/fingerprint_discovery_tests.rs"]
mod fingerprint_discovery_tests;

pub mod frame_probe_error;

#[cfg(test)]
#[path = "_tests_/frame_probe_map_tests.rs"]
mod frame_probe_map_tests;

#[cfg(test)]
#[path = "_tests_/assembly_support.rs"]
mod assembly_support;

#[cfg(test)]
#[path = "_tests_/assembly_tests.rs"]
mod assembly_tests;

#[cfg(test)]
#[path = "_tests_/reservation_tests.rs"]
mod reservation_tests;

#[cfg(test)]
#[path = "_tests_/comparison/mod.rs"]
mod comparison_tests;

mod resource_bytes;

#[cfg(test)]
#[path = "_tests_/stage_spill_support.rs"]
mod stage_spill_support;
#[cfg(test)]
#[path = "_tests_/stage_support.rs"]
mod stage_support;

#[cfg(test)]
#[path = "_tests_/stage_writer_tests.rs"]
mod stage_writer_tests;

#[cfg(test)]
#[path = "_tests_/stage_interleaving_tests.rs"]
mod stage_interleaving_tests;

#[cfg(test)]
#[path = "_tests_/assembly_views_tests.rs"]
mod assembly_views_tests;

#[cfg(test)]
#[path = "_tests_/assembly_view_usage_tests.rs"]
mod assembly_view_usage_tests;

#[cfg(test)]
#[path = "_tests_/assembly_views_support.rs"]
mod assembly_views_support;

#[cfg(test)]
#[path = "_tests_/assembly_views_stop_tests.rs"]
mod assembly_views_stop_tests;

#[cfg(test)]
#[path = "_tests_/detail_files_size_tests.rs"]
mod detail_files_size_tests;
