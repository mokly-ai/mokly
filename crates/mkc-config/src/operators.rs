//! The API's operator list, read from `MKC_OPERATOR_EMAILS` in every mode.

use mkc_domain::operators::OperatorEmails;

use crate::settings::{EnvironmentConfig, Error, Result};

const OPERATOR_EMAILS_KEY: &str = "MKC_OPERATOR_EMAILS";

/// Startup validation of the operator list.
pub(crate) trait OperatorConfig {
    /// Read the comma-separated list; an absent or empty value names no operator.
    fn operators(&self) -> Result<OperatorEmails>;
}

impl OperatorConfig for EnvironmentConfig {
    fn operators(&self) -> Result<OperatorEmails> {
        let Some(value) = self.environment.get(OPERATOR_EMAILS_KEY) else {
            return Ok(OperatorEmails::default());
        };
        match value.parse() {
            Ok(operators) => Ok(operators),
            Err(_) => Err(Error::Invalid(OPERATOR_EMAILS_KEY)),
        }
    }
}

#[cfg(test)]
#[path = "_tests_/operators_tests.rs"]
mod tests;
