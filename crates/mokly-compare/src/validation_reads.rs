//! Identity reads run between arena borrows, so no call out of a proof holds an arena lock.

use std::sync::Arc;

use mokly_graph::closure::ClosureBuilder;
use mokly_graph::comparison_proof::ContentIdentity;
use mokly_graph::head_validation::{ClosureFacts, DocumentChecks, ValidationRead};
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

/// The place of one read in the previous arena.
#[derive(Clone, Copy)]
pub(crate) enum Stored {
    Fact(usize),
    Outputs(usize),
}

/// One uncharged copy of a kept step, for a replay outside the arena borrow.
pub(crate) enum KeptStep {
    Read {
        stored: Stored,
        kind: ValidationRead,
        path: String,
        identity: ContentIdentity,
    },
    Observe(String),
}

/// Why a view needs one identity, which decides what a cleared arena means for the read.
#[derive(Clone, Copy)]
pub(crate) enum Purpose<'a> {
    /// Prove one stored read. Cleared facts prove nothing, so the read is declined.
    Proof(Kept<'a>, Stored),
    /// Replay the background walk of this route, which needs the identity with no arena too.
    Pass(&'a str),
    /// Record the new walk of this route, only for the next classification.
    Walk(&'a str),
    /// Keep link reads, only for the next classification.
    Links,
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
    pub(crate) fn read(
        &self,
        kind: ValidationRead,
        path: &str,
        purpose: Purpose<'_>,
    ) -> Option<ContentIdentity> {
        let kept = match purpose {
            Purpose::Proof(kept, stored) => Some((kept, stored)),
            _ => None,
        };
        let found = |arena: &Arena, read: Option<Arc<Read>>| {
            let identity = read.as_ref().map(|read| read.identity);
            if let Purpose::Pass(route) | Purpose::Walk(route) = purpose {
                arena.record(route, read);
            }
            identity
        };
        let arenas = [self.current, kept.map(|(kept, _)| kept.arena)];
        let known = self.resident.with_optional(arenas, |[current, previous]| {
            let declined = match purpose {
                Purpose::Proof(..) => previous.is_none(),
                Purpose::Pass(_) => false,
                Purpose::Walk(_) | Purpose::Links => current.is_none(),
            };
            if declined {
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
                .and_then(|(arena, (kept, stored))| arena.kept_read(kept, stored));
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
        steps: &[KeptStep],
        observer: &dyn ClosureBuilder,
    ) -> bool {
        steps.iter().all(|step| match step {
            KeptStep::Read {
                stored,
                kind,
                path,
                identity,
            } => self.read(*kind, path, Purpose::Proof(kept, *stored)) == Some(*identity),
            KeptStep::Observe(path) => {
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
