//! Whole-repository policies and cloud artifact verification.
//!
//! The library exports the policy boundary ([`environment`]), the diagnostics
//! ([`diagnostic`]), the pin-table readers ([`pins`]), the reason validators
//! ([`openapi_reasons`]), and the public path reader ([`split`]), which the
//! private policies reuse.

mod boundary;
pub(crate) mod command;
pub mod diagnostic;
pub mod environment;
mod openapi;
mod openapi_client;
pub mod openapi_reasons;
pub mod pins;
pub(crate) mod runner;
pub mod split;
mod toolchain;
mod whitespace;
