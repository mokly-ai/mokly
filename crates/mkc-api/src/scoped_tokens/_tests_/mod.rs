//! Revoke loop tests over Postgres, with a recording fake of GitHub's revoke
//! call and a clock that each pass sets.

mod recording;
mod retry_tests;
mod revoke_tests;
mod support;
