//! Public family files keep every field and each view's usage, stop a read on a position
//! outside its table, and enforce the build file limit.

mod family;
mod outside_table_tests;
mod read_checks;
mod round_trip_tests;
mod size_tests;
mod slot_round_trip_tests;
