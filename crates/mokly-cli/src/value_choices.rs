//! The accepted values of an option whose given value is not one of them.

use std::fmt;

use clap::Error;
use clap::error::{ContextKind, ContextValue, ErrorKind};

use crate::redaction::Computed;

/// The accepted values of one option, joined with `, ` in definition order.
#[derive(Debug)]
pub(crate) struct ValueChoices(String);

impl ValueChoices {
    /// The accepted values that clap reports for an invalid option value.
    /// Other errors, and options without a fixed set of values, give none.
    pub(crate) fn of(source: &Error) -> Option<Self> {
        if source.kind() != ErrorKind::InvalidValue {
            return None;
        }
        match source.get(ContextKind::ValidValue) {
            Some(ContextValue::Strings(values)) if !values.is_empty() => {
                Some(Self(values.join(", ")))
            }
            _ => None,
        }
    }
}

impl fmt::Display for ValueChoices {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.0)
    }
}

/// Clap fills the valid values of an invalid value error from the possible
/// values of the option in the static `Cli::command` tree, never from input.
impl Computed for &ValueChoices {}
