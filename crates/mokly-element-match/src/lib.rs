//! Aligns element maps so hosts can follow element references across builds.

#![doc = include_str!("../README.md")]

mod alignment;
mod anchor_chain;
mod anchor_runs;
mod anchors;
mod candidate_index;
mod identities;
mod regions;
mod rows;
mod scoring;
mod strings;
mod work;

#[doc(hidden)]
pub use mokly_model::element_map::LookupMemoryStats;
pub use mokly_model::element_map::{CheckedElementMap, LOOKUP_MEMORY_BUDGET, LookupBudget, read};
pub use mokly_model::readers::ReadError;

pub use alignment::{ElementMatch, align};
pub use work::AlignError;

#[cfg(test)]
#[path = "_tests_/anchor_tests.rs"]
mod anchor_tests;
#[cfg(test)]
#[path = "_tests_/bracket_tests.rs"]
mod bracket_tests;
#[cfg(test)]
#[path = "_tests_/crossing_run_tests.rs"]
mod crossing_run_tests;
#[cfg(test)]
#[path = "_tests_/fixtures.rs"]
mod fixtures;
#[cfg(all(test, target_pointer_width = "64"))]
#[path = "_tests_/memory_layout_tests.rs"]
mod memory_layout_tests;
#[cfg(test)]
#[path = "_tests_/region_tests.rs"]
mod region_tests;
#[cfg(test)]
#[path = "_tests_/scoring_tests.rs"]
mod scoring_tests;
#[cfg(test)]
#[path = "_tests_/work_tests.rs"]
mod work_tests;
