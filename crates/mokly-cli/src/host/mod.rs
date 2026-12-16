//! Host one Git checkout on the command's standard streams.

pub mod input;
pub mod lifecycle;
pub mod run;
pub mod settings;
pub mod stderr;
pub mod stdout;
pub mod writers;

mod checkout;
mod lines;
mod requests;
mod wire;

pub use self::checkout::checkout_detail;

#[cfg(test)]
#[path = "_tests_/protocol_capture.rs"]
mod protocol_capture;
