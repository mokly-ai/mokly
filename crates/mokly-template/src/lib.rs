//! Compile and render the template text of Mokly HTML bodies.
#![warn(unreachable_pub)]
#![forbid(unsafe_code)]

pub mod analysis;
pub mod control_attributes;
pub mod engine;
pub mod error;
pub mod html_layout;
pub mod markup;
mod mixed_markup;
pub mod rendered;
pub mod tag_name;

mod analysis_expressions;
mod attribute_values;
mod captured_tags;
mod compiled_body;
mod context;
mod dropped_ranges;
mod forbidden;
mod format;
mod handle_data;
mod handle_writer;
mod html_attributes;
mod lexer;
mod lowering;
mod render_choices;
mod render_pass;
mod render_scope;
mod schema_walk;
mod settings;
mod source_map;
mod standalone_layout;
mod value_path;

#[cfg(test)]
#[path = "_tests_/analysis_tests.rs"]
mod analysis_tests;
#[cfg(test)]
#[path = "_tests_/handle_tests.rs"]
mod handle_tests;
#[cfg(test)]
#[path = "_tests_/lowering_tests.rs"]
mod lowering_tests;
#[cfg(test)]
#[path = "_tests_/render_tests.rs"]
mod render_tests;
#[cfg(test)]
#[path = "_tests_/value_path_tests.rs"]
mod value_path_tests;

#[cfg(test)]
#[path = "_tests_/legacy_path_tests.rs"]
mod legacy_path_tests;
