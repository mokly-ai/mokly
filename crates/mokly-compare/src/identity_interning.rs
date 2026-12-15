//! Equal rule identities of one comparison share one allocation across its views.

use std::cell::RefCell;
use std::collections::BTreeSet;
use std::sync::Arc;

use mokly_css::attribution::{RuleIdentity, RuleObservation};

/// The rule identities of one comparison, keyed by value.
///
/// Each view observes its changed rules alone, so equal rules of different views arrive as
/// equal copies. The consumer passes the rules of each view through the one interner of the
/// comparison. The interner ends with the view stream of the comparison, and the kept views
/// keep the shared copies. The stream consumes every view on one thread, so a `RefCell` is
/// enough.
#[derive(Default)]
pub(crate) struct IdentityInterner {
    identities: RefCell<BTreeSet<Arc<RuleIdentity>>>,
}

impl IdentityInterner {
    /// Give each rule the first allocation of an equal identity in this comparison.
    pub(crate) fn intern(&self, rules: &mut [RuleObservation]) {
        let mut identities = self.identities.borrow_mut();
        for rule in rules {
            if let Some(shared) = identities.get(&rule.identity) {
                rule.identity = Arc::clone(shared);
            } else {
                identities.insert(Arc::clone(&rule.identity));
            }
        }
    }
}

#[cfg(test)]
#[path = "_tests_/identity_interning_tests.rs"]
mod identity_interning_tests;
