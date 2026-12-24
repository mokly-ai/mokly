//! Borrowed fact proofs and optional admission never export retained owners.

use std::mem;
use std::sync::Arc;
use std::sync::atomic::Ordering;

use mokly_graph::comparison_proof::ContentIdentity;
use mokly_graph::head_validation::{ClosureFacts, DocumentChecks, ValidationRead};

use crate::reuse_optional::Arena;
use crate::validation_facts::{Fact, Pending, Read, checks_bytes, closure_bytes};
use crate::validation_reads::Kept;

impl Arena {
    /// Borrow the kept fact of a route whose document key and policy are unchanged.
    pub(crate) fn fact(&self, route: &str, key: ContentIdentity) -> Option<Arc<Fact>> {
        let guard = self.data.read().unwrap_or_else(|error| error.into_inner());
        let fact = guard
            .as_ref()?
            .facts
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .get(route)?
            .clone();
        (fact.key == key).then_some(fact)
    }

    /// Find the read of one input that a view's kept fact or kept outputs hold.
    pub(crate) fn kept_read(
        &self,
        kept: Kept<'_>,
        kind: ValidationRead,
        path: &str,
    ) -> Option<Arc<Read>> {
        let find = |reads: &[Arc<Read>]| {
            reads
                .iter()
                .find(|read| read.kind == kind && *read.route == *path)
                .cloned()
        };
        self.fact(kept.route, kept.key)
            .and_then(|fact| find(&fact.reads))
            .or_else(|| {
                self.outputs(kept.route, kept.key)
                    .and_then(|outputs| find(&outputs.reads))
            })
    }

    pub(crate) fn keep(&self, route: &str, fact: &Arc<Fact>) {
        let guard = self.data.read().unwrap_or_else(|error| error.into_inner());
        let Some(data) = &*guard else {
            return;
        };
        if data
            .charge
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .grow(mem::size_of::<(Arc<str>, Arc<Fact>)>() + route.len() + 320)
        {
            data.facts
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .insert(Arc::from(route), fact.clone());
        }
    }

    pub(crate) fn finish(
        &self,
        route: &str,
        key: Option<ContentIdentity>,
        closure: &ClosureFacts,
        checks: Option<DocumentChecks>,
    ) {
        let guard = self.data.read().unwrap_or_else(|error| error.into_inner());
        let Some(data) = &*guard else {
            return;
        };
        let Some(mut pending) = data
            .pending
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .remove(route)
        else {
            return;
        };
        let Some(key) = key.filter(|_| pending.complete) else {
            return;
        };
        pending.charge.shrink(mem::size_of::<Pending>());
        let bytes = mem::size_of::<Fact>() + 64 + closure_bytes(closure);
        if !pending.charge.grow(bytes + checks_bytes(checks.as_ref())) {
            return;
        }
        let fact = Arc::new(Fact {
            key,
            closure: ClosureFacts {
                files: closure.files.clone(),
                warnings: closure.warnings.clone(),
                replay: pending.observed,
            },
            reads: pending.reads,
            steps: pending.steps,
            checks,
            _charge: pending.charge,
        });
        data.facts
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .insert(Arc::from(route), fact);
    }

    pub(crate) fn finish_inputs(&self) {
        let guard = self.data.read().unwrap_or_else(|error| error.into_inner());
        if let Some(data) = &*guard {
            let mut inputs = data
                .inputs
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            *inputs = Default::default();
            data.charge
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .shrink(data.input_bytes.swap(0, Ordering::Relaxed));
            data.pending
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .clear();
            if !data.consistent.load(Ordering::Relaxed) {
                data.facts
                    .lock()
                    .unwrap_or_else(|error| error.into_inner())
                    .clear();
                data.outputs
                    .lock()
                    .unwrap_or_else(|error| error.into_inner())
                    .clear();
            }
        }
    }
}
