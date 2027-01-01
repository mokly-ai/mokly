//! Shared head and base JavaScript description, stylesheet, and rendering adapters.

#![warn(unreachable_pub)]

mod bundle;
mod bundle_attempt;
mod bundle_finish;
mod bundle_inputs;
mod bundle_repairs;
mod bundle_style_roots;
mod bundle_styles;
mod bundle_watch;
mod changed_directories;
mod changed_layouts;
mod changed_layouts_failure;
mod context_retention;
mod declarations;
mod definition_handle;
mod definition_input;
mod definitions;
pub mod dependency_usage;
mod diagnostics;
mod edit_plans;
pub mod error;
mod failures;
mod fragments;
mod graph;
mod graph_names;
mod imported_assets;
mod input_stamp;
mod input_stamp_weight;
mod leases;
mod listed_projections;
mod lookup_settlement;
mod module_styles;
mod persistent_identity;
mod physical_entries;
pub mod physical_inputs;
mod plan_directory;
mod plan_inputs;
mod postcss;
mod postcss_cache;
mod postcss_folders;
mod postcss_imports;
mod postcss_inventory;
mod postcss_lookups;
mod postcss_nested;
mod postcss_owners;
mod postcss_read_inventory;
mod postcss_read_names;
mod postcss_replaced;
mod postcss_root;
mod postcss_scan;
mod postcss_turns;
mod program_digest;
mod render_call;
mod render_environment;
mod render_keys;
mod renderer_copies;
mod repository_loads;
mod rewritten_layouts;
pub mod runtime;
mod runtime_base;
mod runtime_factories;
pub mod side;
mod source_evidence;
mod source_lease;
mod source_paths;
mod sources;
mod sources_hint;
mod sources_links;
mod sources_physical;
mod storybook_links;
mod storybook_roots;
mod stylesheet_cache;
mod stylesheet_capture;
mod stylesheet_class_maps;
mod stylesheet_closures;
mod stylesheet_commit;
mod stylesheet_compiler;
mod stylesheet_preparation;
mod stylesheet_record;
mod stylesheet_resolution;
mod stylesheet_store;
mod stylesheet_usage;
mod stylesheet_weight;
mod stylesheets;
mod template_lookups;
mod transformed_inputs;
mod transport_values;
mod vite_base_env;
mod vite_folder_graphs;
mod vite_root_compiler;
mod vite_stylesheets;
mod watch_candidate;
mod watch_mapping;

#[cfg(test)]
#[path = "_tests_/nested_tests.rs"]
mod nested_tests;
#[cfg(test)]
#[path = "_tests_/postcss_tests.rs"]
mod postcss_tests;

#[cfg(test)]
#[path = "_tests_/postcss_retention_tests.rs"]
mod postcss_retention_tests;

#[cfg(test)]
#[path = "_tests_/stylesheet_snapshot_tests.rs"]
mod stylesheet_snapshot_tests;

#[cfg(test)]
#[path = "_tests_/runtime_serialization_tests.rs"]
mod runtime_serialization_tests;
#[cfg(test)]
#[path = "_tests_/source_forwarding_tests.rs"]
mod source_forwarding_tests;

#[cfg(test)]
#[path = "_tests_/source_precedence_tests.rs"]
mod source_precedence_tests;

#[cfg(test)]
#[path = "_tests_/graph_tests.rs"]
mod graph_tests;
#[cfg(test)]
#[path = "_tests_/render_reuse_tests.rs"]
mod render_reuse_tests;
#[cfg(test)]
#[path = "_tests_/stored_call_tests.rs"]
mod stored_call_tests;
#[cfg(test)]
#[path = "_tests_/stored_provenance_tests.rs"]
mod stored_provenance_tests;
