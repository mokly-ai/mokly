//! Token redaction and terminal control escaping before presentation.
//!
//! A [`Message`] holds Mokly's fixed copy, the values that Mokly computes,
//! and input from outside Mokly. Fixed copy is a
//! [`Fixed`](mokly_model::fixed::Fixed): a string literal compiled into the
//! binary, which only the [`fixed!`](mokly_model::fixed!) macro builds.
//! [`Redactor::redact`] hides each secret that reaches into input and escapes
//! the control characters of input. It returns [`SafeText`], which keeps the
//! fixed copy and the computed values unchanged.

mod chain;
mod computed;
mod message;
mod message_text;
mod native_path;
mod printed_key;
mod redactor;
mod safe_text;
mod searched;

pub use chain::Chain;
pub use computed::Computed;
pub use message::{LineFeeds, Message};
pub use native_path::Separators;
pub use printed_key::PrintedKey;
pub use redactor::Redactor;
pub use safe_text::SafeText;
