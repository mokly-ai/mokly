//! Real worker finalization must satisfy every persisted lifecycle constraint.

mod cases;
mod claim_tests;
mod constraint_tests;
mod grant_tests;
mod outcome_tests;
mod recovery_tests;
mod retry_tests;
mod support;
mod takeover_tests;
mod transition_cleanup_tests;

mod upload_cleanup_tests;
