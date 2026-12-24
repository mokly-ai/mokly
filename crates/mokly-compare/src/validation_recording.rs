//! A walk recorder borrows its optional arena only to record a resolved input.

use std::sync::Arc;

use mokly_graph::comparison_proof::ContentIdentity;
use mokly_graph::head_validation::{ValidationRead, ValidationRecorder};
use mokly_graph::types::RenderGeneration;

use crate::reuse_budget::Resident;
use crate::validation_reads::{Inputs, Purpose};

pub(crate) struct Recording<'a> {
    pub(crate) resident: &'a Arc<Resident>,
    pub(crate) arena: Option<usize>,
    pub(crate) generation: &'a dyn RenderGeneration,
    pub(crate) route: &'a str,
}

impl Recording<'_> {
    /// Read and record one input of a background walk's replay.
    pub(crate) fn replay(&self, kind: ValidationRead, route: &str) -> Option<ContentIdentity> {
        self.inputs().read(kind, route, Purpose::Pass(self.route))
    }

    fn inputs(&self) -> Inputs<'_> {
        Inputs {
            resident: self.resident,
            generation: self.generation,
            current: self.arena,
        }
    }
}

impl ValidationRecorder for Recording<'_> {
    fn content(&self, kind: ValidationRead, route: &str, identity: Option<ContentIdentity>) {
        self.resident.with_optional([self.arena, None], |arenas| {
            if let Some(arena) = arenas[0] {
                let read = arena.actual(self.resident, kind, route, identity);
                arena.record(self.route, read);
            }
        });
    }
    fn input(&self, kind: ValidationRead, route: &str) {
        self.inputs().read(kind, route, Purpose::Walk(self.route));
    }
    fn observe(&self, path: &str) {
        self.resident.with_optional([self.arena, None], |arenas| {
            if let Some(arena) = arenas[0] {
                arena.observe(self.route, path);
            }
        });
    }
    fn unknown(&self) {
        self.resident.with_optional([self.arena, None], |arenas| {
            if let Some(arena) = arenas[0] {
                arena.pending(self.route, |pending| pending.complete = false);
            }
        });
    }
}
