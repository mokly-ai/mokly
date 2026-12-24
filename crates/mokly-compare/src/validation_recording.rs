//! A walk recorder borrows its optional arena only to record a resolved input.

use std::sync::Arc;

use mokly_graph::comparison_proof::ContentIdentity;
use mokly_graph::head_validation::{ValidationRead, ValidationRecorder};
use mokly_graph::types::RenderGeneration;

use crate::reuse_budget::Resident;
use crate::validation_reads::Inputs;

pub(crate) struct Recording<'a> {
    pub(crate) resident: &'a Arc<Resident>,
    pub(crate) arena: Option<usize>,
    pub(crate) generation: &'a dyn RenderGeneration,
    pub(crate) route: &'a str,
}

impl Recording<'_> {
    /// Record one input of the walk and return its current identity.
    pub(crate) fn read(&self, kind: ValidationRead, route: &str) -> Option<ContentIdentity> {
        Inputs {
            resident: self.resident,
            generation: self.generation,
            current: self.arena,
        }
        .read(kind, route, None, Some(self.route))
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
        if self
            .resident
            .with_optional([self.arena, None], |[arena, _]| arena.is_some())
        {
            self.read(kind, route);
        }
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
