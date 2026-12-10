//! Agent session REST inputs, views, and transactional actions.

pub(crate) mod admission;
mod branch_list;
pub(crate) mod busy_session;
pub(crate) mod composition;
mod credits;
pub(crate) mod event_views;
pub(crate) mod file_diff;
pub(crate) mod input;
mod names;
pub(crate) mod pull_request;
mod reads;
mod sandbox_place;
mod sandboxes;
pub(crate) mod screen_grant;
pub(crate) mod service;
pub(crate) mod start_branches;
mod starts;
mod tabs;
mod turn_event_views;
pub(crate) mod views;
mod writes;

#[cfg(test)]
#[path = "_tests_/mod.rs"]
pub(crate) mod tests;
