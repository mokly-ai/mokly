//! Mokly command grammar and pure terminal presentation.

#![warn(unreachable_pub)]

mod base_failures;
pub mod build;
pub mod build_attempt;
pub mod build_output;
pub mod cancellation;
pub mod cancelled_work;
pub mod capture_workers;
pub mod cause_lines;
pub mod changes_output;
pub mod codes;
pub mod command_suggestion;
pub mod computed_values;
#[cfg(unix)]
pub mod connect;
pub mod embedded_skills;
pub mod error_blocks;
pub mod errors;
pub mod grammar;
mod html_errors;
mod login_options;
pub mod login_output;
pub mod options;
pub mod output;
pub mod parsing;
pub mod publication;
pub mod publish_errors;
pub mod recovery_output;
pub mod redaction;
pub mod render_counts;
mod render_errors;
pub mod serial_stylesheets;
pub mod serve;
pub mod serve_errors;
pub mod serve_output;
pub mod serve_settings;
mod skills_options;
#[cfg(unix)]
pub mod temporary_files;
mod value_choices;
pub mod version;
pub mod warnings;

mod base_diagnostics;
mod changes_diagnostics;

mod build_changes;
mod changes_policy;
pub mod static_build;
mod static_build_stage;
pub mod watch_output;

pub mod pre_installation;

pub mod static_errors;

mod tag_prefixes;
mod unprinted;

pub mod static_admission;

pub mod publication_signals;

mod build_prepare;
pub mod watch_diagnostics;

mod cancelled_stream;
