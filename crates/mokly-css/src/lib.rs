//! Stylesheet delivery, asset rewriting, and stable CSS Modules.
#![warn(unreachable_pub)]

pub mod compile_lookups;
pub mod compiler;
pub mod delivery_record;
pub mod dependencies;
pub mod error;
mod import_lookup;
pub mod import_names;
mod import_start;
pub mod modules;
pub mod names;
pub mod paths;
pub mod reference_cache;
pub mod resolution;
pub mod resolver;
pub mod syntax;
pub mod types;
pub mod vite;
pub mod watch_inputs;

mod asset_lookup;
mod delivery;
mod file_lookup;
mod module_checks;
mod module_integrity;
mod own_package;
mod package;
mod package_copy;
mod package_exports;
mod rename;
mod rename_animations;
mod rename_output;
mod rename_selectors;
mod source_position;
mod workspace_extends;
mod workspace_files;
mod workspace_sources;
mod workspace_tsconfig;

pub use workspace_sources::workspace_package_name;

#[cfg(test)]
#[path = "_tests_/compiler_tests.rs"]
mod compiler_tests;
#[cfg(test)]
#[path = "_tests_/module_diagnostics_tests.rs"]
mod module_diagnostics_tests;
#[cfg(test)]
#[path = "_tests_/modules_tests.rs"]
mod modules_tests;
#[cfg(test)]
#[path = "_tests_/resolver_tests.rs"]
mod resolver_tests;
#[cfg(test)]
#[path = "_tests_/syntax_tests.rs"]
mod syntax_tests;
#[cfg(test)]
#[path = "_tests_/wrapper_advice_tests.rs"]
mod wrapper_advice_tests;
#[cfg(test)]
#[path = "_tests_/wrapper_table_tests.rs"]
mod wrapper_table_tests;

pub mod parsed_cache;
mod reader_index;
pub mod rule_collection;
mod rule_syntax;
pub mod rules;
mod token_change;
mod token_references;

pub mod containment;
pub mod document_readers;
pub mod match_tree;
pub mod rule_matching;
mod selector_element;
pub mod selector_evidence;
mod selector_impl;
mod selector_matching;
mod selector_scope;

pub mod attribution;
mod attribution_membership;
mod attribution_records;

#[cfg(test)]
#[path = "_tests_/rule_tests.rs"]
mod rule_tests;

#[cfg(test)]
#[path = "_tests_/custom_property_tests.rs"]
mod custom_property_tests;

#[cfg(test)]
#[path = "_tests_/has_depth_tests.rs"]
mod has_depth_tests;

pub mod inline_attribution;

pub mod observation;

#[cfg(test)]
#[path = "_tests_/attribution_tests.rs"]
mod attribution_tests;

#[cfg(test)]
#[path = "_tests_/attribution_prune_tests.rs"]
mod attribution_prune_tests;

#[cfg(test)]
#[path = "_tests_/physical_ownership_tests.rs"]
mod physical_ownership_tests;

#[cfg(test)]
#[path = "_tests_/scoped_universal_tests.rs"]
mod scoped_universal_tests;

mod compiler_assets;
mod css_boundaries;
mod selector_nesting;

mod lookup_roots;

mod rename_rules;
mod rule_walk;
mod token_grammar;
mod token_sections;
mod token_statement;
mod token_tree;

#[cfg(test)]
#[path = "_tests_/deep_scanner_tests.rs"]
mod deep_scanner_tests;
