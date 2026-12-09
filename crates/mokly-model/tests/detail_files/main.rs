//! Public family files keep every field, each view's usage and a variant's own controls, stop a
//! read on a position outside its table, and enforce the build file limit.

mod family;
mod outside_table_tests;
mod own_controls_tests;
mod read_checks;
mod round_trip_tests;
mod size_tests;
mod slot_round_trip_tests;
