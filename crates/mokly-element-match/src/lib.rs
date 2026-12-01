//! Aligns element maps so hosts can follow element references across builds.

#![doc = include_str!("../README.md")]

mod alignment;
mod anchors;
mod identities;
mod regions;
mod rows;
mod scoring;

pub use alignment::{ElementMatch, align};

#[cfg(test)]
#[path = "_tests_/anchor_tests.rs"]
mod anchor_tests;
#[cfg(test)]
#[path = "_tests_/fixtures.rs"]
mod fixtures;
#[cfg(test)]
#[path = "_tests_/region_tests.rs"]
mod region_tests;
#[cfg(test)]
#[path = "_tests_/scoring_tests.rs"]
mod scoring_tests;
