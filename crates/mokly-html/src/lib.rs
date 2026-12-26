//! Annotated HTML trees and catalogue document composition.
#![warn(unreachable_pub)]

mod compose_start;
pub mod composition;
pub mod controls;
pub mod delivered_document;
pub mod diagnostic_code;
pub mod embeds;
pub mod error;
pub mod fragment;
pub mod links;
pub mod prepared_root;
mod root_context_weight;

#[cfg(test)]
#[path = "_tests_/author_navigation_tests.rs"]
mod author_navigation_tests;
pub mod markdown;
pub mod normalization;
pub mod parse;
pub mod props;
pub mod safety;
pub mod serialize;
pub mod source_checks;
pub mod template_routes;
pub mod tree;
pub mod url_safety;

mod assembly;
mod attribute_handles;
mod autolinks;
mod callback_page;
mod component_props;
mod component_root;
mod components;
mod compose_finish;
mod compose_machine;
mod context;
mod context_drop;
mod control_roots;
mod control_tiers;
mod document_style;
mod elements;
mod error_text;
mod expansion;
mod foreign_content;
mod forwarded_slots;
mod fragment_rebase;
mod fragment_validation;
mod html_arena;
mod html_sink;
mod ignore_checks;
mod instance_names;
mod javascript;
mod javascript_request;
mod link_destination;
mod link_targets;
mod marker_auth;
mod marker_regions;
mod marker_syntax;
mod markers;
mod normalization_annotate;
mod normalized_keys;
mod normalized_plaintext;
mod normalized_regions;
mod normalized_usage;
mod noscript_tags;
mod noscript_text;
mod parse_cache;
mod parse_capacity;
mod parse_result;
mod pipeline;
mod placeholders;
mod raw_markers;
mod regions;
mod relative_links;
mod root_inputs;
mod slots;
mod source_locations;
mod story_failure;
mod text_mode;
mod tree_debug;
mod tree_equality;
mod tree_traits;
mod tree_transform;

#[cfg(test)]
#[path = "_tests_/callback_diagnostics_tests.rs"]
mod callback_diagnostics_tests;
#[cfg(test)]
#[path = "_tests_/control_output_sweep_tests.rs"]
mod control_output_sweep_tests;
#[cfg(test)]
#[path = "_tests_/control_tests.rs"]
mod control_tests;
#[cfg(test)]
#[path = "_tests_/control_tier_sweep_tests.rs"]
mod control_tier_sweep_tests;
#[cfg(test)]
#[path = "_tests_/foreign_plaintext_tests.rs"]
mod foreign_plaintext_tests;
#[cfg(test)]
#[path = "_tests_/fragment_tests.rs"]
mod fragment_tests;
#[cfg(test)]
#[path = "_tests_/marker_tests.rs"]
mod marker_tests;
#[cfg(test)]
#[path = "_tests_/navigation_sweep_tests.rs"]
mod navigation_sweep_tests;
#[cfg(test)]
#[path = "_tests_/noscript_nested_tests.rs"]
mod noscript_nested_tests;
#[cfg(test)]
#[path = "_tests_/noscript_tests.rs"]
mod noscript_tests;
#[cfg(test)]
#[path = "_tests_/numeric_warning_tests.rs"]
mod numeric_warning_tests;
#[cfg(test)]
#[path = "_tests_/parser_tests.rs"]
mod parser_tests;
#[cfg(test)]
#[path = "_tests_/props_tests.rs"]
mod props_tests;
#[cfg(test)]
#[path = "_tests_/raw_text_context_tests.rs"]
mod raw_text_context_tests;
#[cfg(test)]
#[path = "_tests_/safety_tests.rs"]
mod safety_tests;
#[cfg(test)]
#[path = "_tests_/stored_root_tests.rs"]
mod stored_root_tests;
#[cfg(test)]
#[path = "_tests_/support.rs"]
mod support;
#[cfg(test)]
#[path = "_tests_/template_cache_tests.rs"]
mod template_cache_tests;
#[cfg(test)]
#[path = "_tests_/template_composition_tests.rs"]
mod template_composition_tests;
#[cfg(test)]
#[path = "_tests_/template_diagnostic_tests.rs"]
mod template_diagnostic_tests;
#[cfg(test)]
#[path = "_tests_/template_element_tests.rs"]
mod template_element_tests;
#[cfg(test)]
#[path = "_tests_/template_instance_tests.rs"]
mod template_instance_tests;
#[cfg(test)]
#[path = "_tests_/template_plaintext_tests.rs"]
mod template_plaintext_tests;
#[cfg(test)]
#[path = "_tests_/template_values_tests.rs"]
mod template_values_tests;
#[cfg(test)]
#[path = "_tests_/text_mode_tests.rs"]
mod text_mode_tests;
#[cfg(test)]
#[path = "_tests_/url_safety_tests.rs"]
mod url_safety_tests;

#[cfg(test)]
#[path = "_tests_/deep_context_tests.rs"]
mod deep_context_tests;

#[cfg(test)]
#[path = "_tests_/style_metadata_tests.rs"]
mod style_metadata_tests;

#[cfg(test)]
#[path = "_tests_/plaintext_root_tests.rs"]
mod plaintext_root_tests;

#[cfg(test)]
#[path = "_tests_/ignore_composition_tests.rs"]
mod ignore_composition_tests;
#[cfg(test)]
#[path = "_tests_/ignore_parsing_tests.rs"]
mod ignore_parsing_tests;

#[cfg(test)]
#[path = "_tests_/html5lib_corpus_tests.rs"]
mod html5lib_corpus_tests;
#[cfg(test)]
#[path = "_tests_/pipeline_differential_tests.rs"]
mod pipeline_differential_tests;
#[cfg(test)]
#[path = "_tests_/pipeline_tests.rs"]
mod pipeline_tests;
#[cfg(test)]
#[path = "_tests_/token_tree_agreement_tests.rs"]
mod token_tree_agreement_tests;

#[cfg(test)]
#[path = "_tests_/completion_admission_tests.rs"]
mod completion_admission_tests;
