//! Identity reads run between arena borrows, so no call out of a proof holds an arena lock.

use std::sync::Arc;

use mokly_graph::closure::ClosureBuilder;
use mokly_graph::comparison_proof::ContentIdentity;
use mokly_graph::head_validation::{ClosureFacts, DocumentChecks, ValidationRead};
use mokly_graph::head_walks::WalkStep;
use mokly_graph::types::RenderGeneration;

use crate::reuse_budget::Resident;
use crate::reuse_optional::Arena;
use crate::validation_facts::Read;

/// One view's facts in the previous arena, whose document key and policy are unchanged.
#[derive(Clone, Copy)]
pub(crate) struct Kept<'a> {
    pub(crate) arena: usize,
    pub(crate) route: &'a str,
    pub(crate) key: ContentIdentity,
}

/// The current inputs of one attempt, shared through the current arena when it exists.
/// A borrow only looks up, copies, or records. It ends before each identity read and
/// observer call, and no charged owner leaves it, so a reservation can reclaim every arena.
pub(crate) struct Inputs<'a> {
    pub(crate) resident: &'a Arc<Resident>,
    pub(crate) generation: &'a dyn RenderGeneration,
    pub(crate) current: Option<usize>,
}

impl Inputs<'_> {
    /// Read one input's current identity, shared with the other views of this attempt.
    /// An equal read of the `kept` view is shared. A cleared `kept` arena proves nothing, so
    /// it declines the read. The read joins the pending walk of the `record` route.
    pub(crate) fn read(
        &self,
        kind: ValidationRead,
        path: &str,
        kept: Option<Kept<'_>>,
        record: Option<&str>,
    ) -> Option<ContentIdentity> {
        let found = |arena: &Arena, read: Option<Arc<Read>>| {
            let identity = read.as_ref().map(|read| read.identity);
            if let Some(route) = record {
                arena.record(route, read);
            }
            identity
        };
        let arenas = [self.current, kept.map(|kept| kept.arena)];
        let known = self.resident.with_optional(arenas, |[current, previous]| {
            if kept.is_some() && previous.is_none() {
                return Some(None);
            }
            let current = current?;
            Some(found(current, current.known(kind, path)?))
        });
        if let Some(identity) = known {
            return identity;
        }
        let identity = self.generation.validation_identity(kind, path);
        self.resident.with_optional(arenas, |[current, previous]| {
            let Some(current) = current else {
                return identity;
            };
            let previous = previous
                .zip(kept)
                .and_then(|(arena, kept)| arena.kept_read(kept, kind, path));
            found(
                current,
                current.input(self.resident, kind, path, previous.as_ref(), identity),
            )
        })
    }

    /// Replay the walk order and stop at the first read whose identity changed.
    pub(crate) fn prove(
        &self,
        kept: Kept<'_>,
        steps: &[WalkStep],
        observer: &dyn ClosureBuilder,
    ) -> bool {
        steps.iter().all(|step| match step {
            WalkStep::Read(kind, path, identity) => {
                self.read(*kind, path, Some(kept), None) == Some(*identity)
            }
            WalkStep::Observe(path) => {
                observer.observe(kept.route, path);
                true
            }
        })
    }

    /// Prove a kept closure after the checked read whose current checks the caller passes.
    pub(crate) fn reuse(
        &self,
        kept: Kept<'_>,
        observer: &dyn ClosureBuilder,
        checks: Option<&DocumentChecks>,
    ) -> Option<ClosureFacts> {
        let steps = self
            .resident
            .with_optional([Some(kept.arena), None], |[previous, _]| {
                let fact = previous?.fact(kept.route, kept.key)?;
                (fact.checks.is_none() || fact.checks.as_ref() == checks).then(|| fact.walk())
            })?;
        if !self.prove(kept, &steps, observer) {
            return None;
        }
        self.resident
            .with_optional([Some(kept.arena), self.current], |[previous, current]| {
                let fact = previous?.fact(kept.route, kept.key)?;
                if let Some(current) = current {
                    current.keep(kept.route, &fact);
                }
                Some(ClosureFacts {
                    files: fact.closure.files.clone(),
                    warnings: fact.closure.warnings.clone(),
                    replay: Vec::new(),
                })
            })
    }
}

#[cfg(test)]
#[path = "_tests_/validation_replay_tests.rs"]
mod validation_replay_tests;
