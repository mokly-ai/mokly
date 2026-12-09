//! Cross-tenant operator reads: newest-first account and workspace pages, the records of
//! one account or one workspace, the aggregate counts and the stored daily history, one
//! statement each.

mod accounts;
mod activity;
mod counts;
mod history;
mod lists;
mod reads;
mod summary;
