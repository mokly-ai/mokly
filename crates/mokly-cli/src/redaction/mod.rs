//! Token redaction and terminal control escaping before presentation.
//!
//! A [`Message`] holds Mokly's fixed copy, the values that Mokly computes,
//! and input from outside Mokly. Fixed copy is a [`Fixed`]: a string literal
//! compiled into the binary, which only the [`fixed!`](crate::fixed) macro
//! builds. [`Redactor::redact`] hides each secret that reaches into input and
//! escapes the control characters of input. It returns [`SafeText`], which
//! keeps the fixed copy and the computed values unchanged.

mod fixed;
mod message;
mod message_text;
mod redactor;
mod safe_text;

pub use fixed::Fixed;
pub use message::{Computed, LineFeeds, Message};
pub use redactor::Redactor;
pub use safe_text::SafeText;
