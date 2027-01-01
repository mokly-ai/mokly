//! Shared process fixtures preserve explicit readiness and cleanup.

mod dangling_link_tests;
mod html_dependency_tests;
mod late_repair_tests;
mod lifecycle_tests;
mod linked_read_tests;
mod module_link_tests;
mod module_watch_tests;
mod preparation_warning_tests;
mod replaced_folder_tests;
mod support;
mod warning_tests;
mod watch_tests;

mod fixture;
mod postcss_restart_tests;
mod sidecar_repair_tests;
mod startup_edit_tests;
mod startup_tests;
mod stylesheet_install_tests;
mod stylesheet_repair_tests;
mod stylesheet_resolution_tests;
