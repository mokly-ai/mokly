//! Send Mokly and agent runner tracing warnings through Connect's redactor.

use std::sync::{Arc, PoisonError, RwLock};

use crate::warnings::Warnings;

use super::lines::Reporter;

/// Share the reporter used by tracing before and after the code exchange.
#[derive(Clone)]
pub struct WarningSink(Arc<RwLock<Arc<Reporter>>>);

impl WarningSink {
    /// Start with a reporter that knows the code.
    pub fn new(reporter: Arc<Reporter>) -> Self {
        Self(Arc::new(RwLock::new(reporter)))
    }

    /// Switch to the reporter that also knows the link token.
    pub(super) fn replace(&self, reporter: Arc<Reporter>) {
        *self.0.write().unwrap_or_else(PoisonError::into_inner) = reporter;
    }
}

impl Warnings for WarningSink {
    /// Write a warning through the current redacting reporter.
    fn warning(&self, text: &str) {
        let reporter = self
            .0
            .read()
            .unwrap_or_else(PoisonError::into_inner)
            .clone();
        reporter.warning(text);
    }
}

#[cfg(test)]
#[path = "_tests_/warnings_tests.rs"]
mod warnings_tests;
