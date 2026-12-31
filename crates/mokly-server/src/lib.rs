//! Local catalogue HTTP delivery with injected rendering and lifecycle services.

#![warn(unreachable_pub)]

mod accept;
pub mod application;
mod application_evidence;
mod asset_file;
mod asset_response;
pub mod assets;
mod authored_assets;
pub mod authored_delivery;
mod authored_file;
pub mod backend;
mod backend_assets;
mod backend_document;
mod backend_preview;
mod backend_render;
mod backend_stylesheets;
pub mod background;
mod background_admission;
pub mod background_dispatch;
pub mod background_read;
pub mod build_state;

mod background_batch;
pub mod background_capacity;
pub mod background_stage;
#[cfg(test)]
#[path = "_tests_/background_support.rs"]
pub(crate) mod background_support;
pub mod changes;
pub mod changes_background;
mod changes_detail;
mod changes_execution;
pub mod changes_install;
mod changes_seed;
pub mod changes_signal;
mod clients;
pub mod clock;
#[cfg(test)]
#[path = "_tests_/comparison_cache_tests.rs"]
mod comparison_cache_tests;
pub mod comparison_capture;
mod comparison_collector;
mod comparison_digests;
mod comparison_files;
pub mod comparison_graph;
mod comparison_head;
mod comparison_metadata;
mod comparison_requests;
mod comparison_routes;
pub mod comparison_store;
#[cfg(test)]
#[path = "_tests_/delivery_support.rs"]
mod delivery_support;
mod detail_encoding;
mod detail_family;
pub mod detail_publication;
pub mod diagnostics;
pub mod entropy;
pub mod error;
pub mod evidence;
mod file_pass;
pub mod foreground;
pub mod generation;
pub mod host_origin;
mod json_delivery;
#[cfg(test)]
#[path = "_tests_/json_delivery_tests.rs"]
mod json_delivery_tests;
mod live;
pub mod live_files;
pub mod live_port;
mod live_publication;
mod live_routes;
pub mod live_views;
pub mod preview;
mod preview_route;
mod priority;
pub mod probe_completion;
pub mod public_read;
pub mod publication;
pub mod rebuilds;
pub mod render_overrides;
mod render_record;
pub mod render_request;
mod replacement;
mod response;
pub mod revision;
pub mod revision_file;
pub mod runtime;
mod security;
mod shared_publication;
pub mod shutdown;
pub mod snapshot;
mod snapshot_json;
mod validator;
pub mod warnings;
pub mod work;
mod work_page;

#[cfg(test)]
#[path = "_tests_/publication_support.rs"]
mod publication_support;

#[cfg(test)]
#[path = "_tests_/evidence_scale_tests.rs"]
mod evidence_scale_tests;

#[cfg(test)]
#[path = "_tests_/replacement_tests.rs"]
mod replacement_tests;

pub mod asset_streams;

mod generated_routes;
mod work_active;
mod work_background;
mod work_delivery;
mod work_job;

#[cfg(test)]
#[path = "_tests_/replacement_publication_tests.rs"]
mod replacement_publication_tests;

#[cfg(test)]
#[path = "_tests_/comparison_support.rs"]
mod comparison_support;

#[cfg(test)]
#[path = "_tests_/changes_support.rs"]
mod changes_support;

#[cfg(test)]
#[path = "_tests_/changes_trace_support.rs"]
mod changes_trace_support;

#[cfg(test)]
#[path = "_tests_/quiet_completion_tests.rs"]
mod quiet_completion_tests;

#[cfg(test)]
#[path = "_tests_/quiet_http_completion_tests.rs"]
mod quiet_http_completion_tests;

#[cfg(test)]
#[path = "_tests_/render_body_snapshot_tests.rs"]
mod render_body_snapshot_tests;

#[cfg(test)]
#[path = "_tests_/publication_sequence/mod.rs"]
mod publication_sequence;
