//! Content-addressed catalogue rendering and bounded process caches.
#![warn(unreachable_pub)]

pub mod allocation;
pub mod background;
pub mod base_files;
pub mod cache;
pub mod cache_export;
pub mod cache_handle;

mod cache_encoder_pool;
mod cache_encoding;
mod cache_state;
mod cache_tier;
mod cache_transit;
pub mod capture_window;
pub mod closure;
pub mod collection;
pub mod collection_input;
pub mod comparison_input;
pub mod comparison_proof;
pub mod comparison_stream;
pub mod delivery_inputs;
mod dependency_inputs;
mod document_annotations;
pub mod document_codec;
pub mod document_error;
mod document_identity;
mod document_metadata;
mod document_nodes;
mod document_persistence;
mod document_records;
pub mod document_store;
mod document_store_metadata;
mod document_usage;
mod document_weight;
mod document_writer;
pub mod error;
mod error_text;
mod fragment_weight;
pub mod fragments;
pub mod graph;
pub mod head_validation;
pub mod head_walks;
pub mod key;
mod link_index;
mod link_results;
pub mod packed_closure;
mod packed_instance;
mod packed_records;
mod packed_usage;
pub mod packed_view;
mod packed_wire_props;
pub mod policy;
pub mod prefetch;
pub mod public_denial;
pub mod public_inputs;
mod public_locations;
pub mod reference_index;
pub mod reference_positions;
pub mod references;
mod render_calculation;
pub mod render_class;
mod render_closure;
mod render_exporters;
pub mod render_inputs;
mod render_module_records;
mod render_preparation;
mod render_reuse;
mod render_whole;
pub mod route_inventory;
mod source_aliases;
pub mod source_snapshot;
pub mod types;
pub mod urls;
pub mod viewer_fonts;
mod worker_context;
pub mod workers;

mod asset_base;
mod asset_tokens;
mod background_render;
mod component_keys;
mod config_key;
mod evaluation;
mod head_links;
mod imported_assets;
mod markdown_assets;
mod markdown_links;
mod markdown_sources;
mod planning;
mod rendering;
mod requests;
mod resource_digests;
mod resource_edges;
pub mod resource_inputs;
mod resource_keys;
mod routing_inputs;
mod routing_records;
pub mod session;
mod session_build;
mod session_head;
mod session_lookup;
mod session_proof;
mod session_render;
mod session_render_reuse;
pub mod styles;
mod stylesheet_jobs;
mod stylesheet_keys;
mod stylesheet_links;
mod stylesheet_routes;
pub mod stylesheet_text;
mod validation;
pub mod watch_rules;
mod weight;

#[cfg(test)]
#[path = "_tests_/boundaries_tests.rs"]
mod boundaries_tests;
#[cfg(test)]
#[path = "_tests_/cache_tests.rs"]
mod cache_tests;

mod resource_access;

mod closure_prefetch;
mod closure_seeds;
mod closure_target;
mod closure_walk;
#[cfg(test)]
#[path = "_tests_/rendering_tests.rs"]
mod rendering_tests;
pub mod resource_reach;
#[cfg(test)]
#[path = "_tests_/snapshot_tests.rs"]
mod snapshot_tests;

mod document_composition;
mod planning_resources;
mod temporary;
mod transient_documents;

#[cfg(test)]
#[path = "_tests_/cancellation_tests.rs"]
mod cancellation_tests;

#[cfg(test)]
#[path = "_tests_/reference_tests.rs"]
mod reference_tests;

pub mod asset_delivery;

mod collection_jobs;
mod document_capacity;
mod document_export;
mod document_node_capacity;
pub mod export_memory;
mod prefetch_state;
mod session_collection;
mod session_persistence;
mod session_prefetch;
pub mod store_memory;
pub mod validation_summary;
mod view_lead;
mod view_pass;
pub mod view_validation;
pub mod write_activity;

#[cfg(test)]
#[path = "_tests_/style_memo_tests.rs"]
mod style_memo_tests;

#[cfg(test)]
#[path = "_tests_/comparison_usage_tests.rs"]
mod comparison_usage_tests;
