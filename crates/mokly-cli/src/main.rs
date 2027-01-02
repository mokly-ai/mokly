//! Mokly binary composition root.

use mimalloc::MiMalloc;

#[cfg(target_os = "linux")]
use crate::allocator::{ProcessHugePages, TransparentHugePages};

mod allocator;
mod base_dependencies;
mod base_dependency_selection;
mod base_dependency_sources;

mod base_render_admission;
mod bundle_runtime;
mod cache_directory;
mod cause_text;
mod changes_base;
mod changes_base_sources;
mod changes_freshness;
mod changes_runtime;
mod changes_source_admission;
mod changes_static;
mod changes_validation_admission;
mod command_diagnostics;
mod compile_lookups;
#[cfg(windows)]
mod console_input_mode;
#[cfg(test)]
#[path = "_tests_/dependency_source_support.rs"]
mod dependency_source_support;
mod diagnostic_lines;
mod entry;
mod entry_build;
mod entry_connect;
mod entry_login;
#[cfg(unix)]
mod entry_mcp;
mod entry_publish;
mod entry_serve;
mod entry_skills;
mod interrupts;
mod login_interaction;
mod one_shot;
mod one_shot_runtime;
mod one_shot_summary;
mod pool_drain;
mod progress_row;
mod publication_runtime;
mod publication_target;
mod raw_mode;
mod render_runtime;
mod render_store_runtime;
mod serve_base;
mod serve_base_cancel;
mod serve_base_key;
mod serve_candidates;
mod serve_capture_cancel;
mod serve_capture_workers;
mod serve_changes;
mod serve_changes_base;
mod serve_changes_classification;
mod serve_changes_native;
mod serve_controls;
mod serve_debounce;
mod serve_delivery;
mod serve_diagnostics;
mod serve_eager;
mod serve_eager_admission;
mod serve_eager_adoption;
mod serve_eager_base;
mod serve_eager_cancel;
mod serve_eager_diagnostics;
mod serve_eager_directory;
mod serve_eager_events;
mod serve_eager_evidence;
mod serve_eager_lifetime;
mod serve_eager_lookup;
mod serve_eager_native;
mod serve_eager_reporting;
mod serve_eager_source_gate;
mod serve_eager_sources;
mod serve_eager_task;
mod serve_eager_validation;
mod serve_eager_work;
mod serve_eager_workers;
mod serve_gate;
mod serve_git;
#[cfg(unix)]
mod serve_keyboard_keys;
#[cfg(unix)]
mod serve_keyboard_unix;
mod serve_lifecycle;
mod serve_lifeline;
mod serve_main_content;
mod serve_main_entries;
mod serve_main_limits;
mod serve_main_loads;
mod serve_main_record;
mod serve_main_records;
mod serve_main_unnamed;
mod serve_pool;
mod serve_preparation;
mod serve_progress;
mod serve_rebuild;
mod serve_rebuild_action;
mod serve_reporter;
mod serve_return;
mod serve_rule_files;
mod serve_services;
mod serve_shutdown;
mod serve_signals;
mod serve_state;
mod serve_terminal;
mod serve_timing;
mod serve_trace;
mod serve_trace_cache;
mod serve_trace_fields;
mod serve_trace_stages;
mod serve_warnings;
mod serve_watch;
mod serve_watch_attempts;
mod serve_watch_dangling;
mod serve_watch_events;
mod serve_watch_files;
mod serve_watch_folders;
mod serve_watch_limited;
mod serve_watch_moves;
mod serve_watch_plan;
mod serve_watch_reports;
mod serve_watch_rules;
mod serve_watch_state;
mod serve_watch_ways;
mod skills_install;
mod static_runtime;
mod static_services;
mod static_setup;
mod stop_signals;
mod terminal;
mod viewer_assets;

#[global_allocator]
static GLOBAL: MiMalloc = MiMalloc;

fn main() -> std::process::ExitCode {
    #[cfg(target_os = "linux")]
    ProcessHugePages.turn_off_by_default();

    #[cfg(all(debug_assertions, target_os = "linux"))]
    if let Some(result) = test_faults::allocator_probe::transparent_huge_pages() {
        return result;
    }

    #[cfg(debug_assertions)]
    if let Some(result) = test_faults::allocator_probe::purge_delay() {
        return result;
    }

    #[cfg(all(debug_assertions, unix))]
    if let Some(result) = test_faults::signal_lifecycle() {
        return result;
    }
    entry::main()
}

mod phase_format;
#[cfg(debug_assertions)]
mod test_faults;

#[cfg(test)]
#[path = "_tests_/warning_support.rs"]
mod warning_support;

#[cfg(test)]
#[path = "_tests_/eager_bundle_reporting_tests.rs"]
mod eager_bundle_reporting_tests;
#[cfg(test)]
#[path = "_tests_/eager_diagnostics_tests.rs"]
mod eager_diagnostics_tests;
#[cfg(test)]
#[path = "_tests_/eager_events_tests.rs"]
mod eager_events_tests;
#[cfg(test)]
#[path = "_tests_/eager_prefetch_tests.rs"]
mod eager_prefetch_tests;
