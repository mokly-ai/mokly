//! The operator list of one environment and the rule that names its operators.

use std::collections::BTreeSet;
use std::result;
use std::str::FromStr;

use thiserror::Error;

use crate::validation;

/// An invalid operator list. No variant carries the value, because it holds personal data.
#[derive(Debug, Error, PartialEq, Eq)]
pub enum Error {
    /// An entry of the list is empty or is not a valid account email.
    #[error("[mkc-domain/operators] an operator list entry is not a valid account email")]
    MalformedEntry,
}

/// Operator list result.
pub type Result<T> = result::Result<T, Error>;

/// The normalized account emails that one environment names as its operators.
///
/// An account is an operator when its normalized email is on the list. The list
/// gives no membership, seat or role. The type omits `Debug`, so that no email
/// reaches a log.
#[derive(Clone, Default)]
pub struct OperatorEmails {
    emails: BTreeSet<String>,
}

impl OperatorEmails {
    /// Whether the account with this email is an operator.
    ///
    /// The email is normalized with the account email rule before the lookup, and an
    /// email that the rule refuses is never an operator.
    pub fn contains(&self, email: &str) -> bool {
        validation::email(email).is_some_and(|email| self.emails.contains(&email))
    }
}

impl FromStr for OperatorEmails {
    type Err = Error;

    /// Parse a comma-separated list, normalizing each entry like any account email.
    ///
    /// A value that is empty after a trim names no operator. Inside a non-empty value,
    /// an empty entry or an entry that the account email rule refuses is malformed.
    fn from_str(value: &str) -> Result<Self> {
        if value.trim().is_empty() {
            return Ok(Self::default());
        }
        let emails = value
            .split(',')
            .map(|entry| validation::email(entry).ok_or(Error::MalformedEntry))
            .collect::<Result<_>>()?;
        Ok(Self { emails })
    }
}

#[cfg(test)]
#[path = "_tests_/operators_tests.rs"]
mod operators_tests;
