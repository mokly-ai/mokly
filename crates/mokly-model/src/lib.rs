//! Shared wire shapes and pure validation for the Mokly core.

#![warn(unreachable_pub)]

pub mod axes;
pub mod bounded_json;
pub mod build_state;
pub mod canonical;
#[cfg(any(test, feature = "test-support"))]
pub mod canonical_view;
pub mod catalogue;
pub mod controls;
pub mod data;
pub mod deployment;
pub mod detail_context;
mod detail_decode;
pub mod detail_encoding;
pub mod detail_entry_read;
mod detail_fields;
mod detail_index;
mod detail_keys;
mod detail_member;
mod detail_placement;
pub mod detail_positions;
pub mod detail_read;
pub mod detail_records;
mod detail_slot;
mod detail_table;
pub mod detail_usage_read;
mod detail_validation;
mod detail_view_check;
pub mod diagnostic;
pub mod element_map;
mod element_map_decode;
mod element_map_encoding;
#[doc(hidden)]
pub mod element_map_memory;
mod element_map_seed;
mod element_map_validation;
mod element_map_wire;
pub mod error;
pub mod evidence;
pub mod family_validation;
#[cfg(any(test, feature = "test-support"))]
#[path = "_tests_/fixture_entry_details.rs"]
pub mod fixture_entry_details;
pub mod host_origin;
pub mod inference;
mod json_integer;
pub mod limits;
pub mod material;
pub mod member_controls;
pub mod namespace;
pub mod nullable;
mod numeric;
pub mod output;
pub mod paths;
mod profile;
pub mod projection;
mod projection_details;
mod projection_records;
mod projection_tree;
pub mod projection_usage;
pub mod prop_schema;
mod public_comparison;
mod public_decode;
pub mod public_detail;
pub mod public_detail_file;
pub mod public_index;
pub mod public_metadata;
mod public_privacy;
pub mod public_records;
mod public_removed;
mod public_validation;
mod public_visual;
pub mod read_contract;
mod read_decode;
pub mod readers;
mod removed_validation;
pub mod routes;
pub mod runtime_diagnostic;
mod tree_validation;
pub mod type_modules;
pub mod typescript;
pub mod usage;
pub mod usage_context;
mod usage_references;
pub mod usage_schemas;
pub mod validation;
pub mod versions;
pub mod wire_decode;
pub mod wire_props;

pub mod review;
pub mod review_affected;
pub mod snapshot;
pub mod snapshot_records;
pub mod storybook;

#[cfg(test)]
#[path = "_tests_/author_checks_tests.rs"]
mod author_checks_tests;

mod catalogue_tree;
pub mod review_order;
pub mod shell;
