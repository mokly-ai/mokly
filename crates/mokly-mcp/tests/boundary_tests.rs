//! The real boundaries of the server, each against a real peer: the reads of
//! serve against local listeners, and the processes of a picture against a
//! fake browser.

#![cfg(unix)]
#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod boundaries;
