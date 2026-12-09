//! Send Mokly and agent runner tracing warnings through Connect's redactor,
//! and share the current reporter with the warnings that outlive a borrow.

use std::sync::{Arc, PoisonError, RwLock};

use crate::warnings::Warnings;

use super::lines::Reporter;
use super::own_warnings::ConnectWarning;

/// Share the current reporter before and after the code exchange.
///
/// The tracing layer, the listener task of the local origin, and the cleanup
/// after the run write through it. So each of their warnings redacts with the
/// secrets of that moment, the link token included after the exchange.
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

    /// Write a warning of the command through the current redacting reporter.
    pub(super) fn warning(&self, warning: ConnectWarning<'_>) {
        self.current().warning(warning);
    }

    /// Clone the current reporter, so that no write holds the lock.
    fn current(&self) -> Arc<Reporter> {
        self.0
            .read()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }
}

impl Warnings for WarningSink {
    /// Write the text of a tracing warning through the current redacting
    /// reporter, as one input part.
    fn warning(&self, text: &str) {
        self.current().library_warning(text);
    }
}

#[cfg(test)]
#[path = "_tests_/warnings_tests.rs"]
mod warnings_tests;
