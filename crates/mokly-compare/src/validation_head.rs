//! Current checked head documents feed optional view proofs before pairing.

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

use mokly_graph::cache::Artifact;
use mokly_graph::closure::ClosureBuilder;
use mokly_graph::comparison_proof::{ComparisonRead, ContentIdentity, DocumentProof, ProofMode};
use mokly_graph::error::Result;
use mokly_graph::head_validation::{
    ClosureFacts, ClosureProof, DocumentChecks, HeadProof, HeadValidation, ValidationRead,
};
use mokly_graph::head_walks::WalkRecord;
use mokly_graph::types::RenderGeneration;
use mokly_graph::viewer_fonts::ViewerFonts;
use mokly_graph::workers::ValidatedView;
use mokly_html::composition::Composed;
use mokly_model::usage::CatalogueUsage;

use crate::reuse_budget::Resident;
use crate::reuse_digest;
use crate::validation_reads::{Inputs, Kept};
use crate::validation_recording::Recording;

pub(crate) struct Head {
    pub(crate) generation: Arc<dyn RenderGeneration>,
    pub(crate) resident: Arc<Resident>,
    pub(crate) previous: Option<usize>,
    pub(crate) current: Option<usize>,
    pub(crate) documents: AtomicUsize,
    pub(crate) reused: AtomicUsize,
    pub(crate) walks: AtomicUsize,
    pub(crate) proofs: Mutex<BTreeMap<String, DocumentProof>>,
    pub(crate) policy: Option<ContentIdentity>,
    forward: bool,
}

impl HeadValidation for Head {
    fn kept(&self, route: &str, builder: &dyn ClosureBuilder) -> HeadProof {
        self.kept_view(route, builder)
    }

    fn document(&self, route: &str) -> Result<Arc<Artifact>> {
        self.documents.fetch_add(1, Ordering::Relaxed);
        let artifact = self.generation.validation_document(route)?;
        self.forward(
            route,
            artifact
                .document
                .as_ref()
                .map(|document| document.usage.clone()),
        );
        Ok(artifact)
    }

    fn closure(
        &self,
        route: &str,
        document: &Composed,
        builder: &dyn ClosureBuilder,
        fonts: ViewerFonts,
        proof: ClosureProof,
        pass: Option<WalkRecord>,
    ) -> Result<ClosureFacts> {
        let key = self.key(route);
        let checks = self.generation.validation_checks(route);
        let mut saved = None;
        if proof == ClosureProof::Unknown
            && let (Some(key), Some(arena)) = (key, self.previous)
        {
            saved = self
                .inputs()
                .reuse(Kept { arena, route, key }, builder, checks.as_ref());
        }
        if saved.is_none()
            && let Some(pass) = pass
        {
            saved = self.replay_pass(route, key, pass, builder, checks.clone());
        }
        if let Some(saved) = saved {
            self.reused.fetch_add(1, Ordering::Relaxed);
            return Ok(saved);
        }
        self.walks.fetch_add(1, Ordering::Relaxed);
        let recording = self.begin(route);
        let closure = builder.collect_recorded(
            route,
            &document.tree,
            &document.resources,
            fonts,
            &recording,
        )?;
        let closure = ClosureFacts {
            files: closure.files,
            warnings: closure.warnings,
            replay: vec![],
        };
        self.finish(route, key, &closure, checks);
        Ok(closure)
    }

    fn validated(&self, route: &str, document: &Composed, view: &ValidatedView) {
        self.keep_validated(route, document, view);
    }
}

impl Head {
    pub(crate) fn new(
        generation: Arc<dyn RenderGeneration>,
        resident: Arc<Resident>,
        previous: Option<usize>,
        current: Option<usize>,
        forward: bool,
    ) -> Self {
        let policy = generation.validation_identity(ValidationRead::Policy, "");
        Self {
            generation,
            resident,
            previous,
            current,
            documents: AtomicUsize::new(0),
            reused: AtomicUsize::new(0),
            walks: AtomicUsize::new(0),
            proofs: Mutex::new(BTreeMap::new()),
            policy,
            forward,
        }
    }

    pub(crate) fn inputs(&self) -> Inputs<'_> {
        Inputs {
            resident: &self.resident,
            generation: self.generation.as_ref(),
            current: self.current,
        }
    }

    /// Start the pending fact of a walk and return its recorder.
    pub(crate) fn begin<'a>(&'a self, route: &'a str) -> Recording<'a> {
        self.resident.with_optional([self.current, None], |arenas| {
            if let Some(arena) = arenas[0] {
                arena.begin(&self.resident, route);
            }
        });
        Recording {
            resident: &self.resident,
            arena: self.current,
            generation: self.generation.as_ref(),
            route,
        }
    }

    /// Keep the pending fact of a walk that recorded every input.
    pub(crate) fn finish(
        &self,
        route: &str,
        key: Option<ContentIdentity>,
        closure: &ClosureFacts,
        checks: Option<DocumentChecks>,
    ) {
        self.resident.with_optional([self.current, None], |arenas| {
            if let Some(arena) = arenas[0] {
                arena.finish(route, key, closure, checks);
            }
        });
    }

    /// Identify a route's facts by its document key and the policy of this generation.
    pub(crate) fn key(&self, route: &str) -> Option<ContentIdentity> {
        self.policy.and_then(|policy| {
            reuse_digest::digest(&(&self.generation.plans().get(route)?.key.0, policy))
        })
    }

    /// Keep the current document proof and usage for the view stream of this attempt.
    pub(crate) fn forward(&self, route: &str, usage: Option<CatalogueUsage>) {
        if self.forward
            && let Some(identity) = self.generation.comparison_identity(
                ComparisonRead::Document,
                route,
                ProofMode::Retained,
            )
        {
            self.proofs
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .insert(route.into(), DocumentProof { identity, usage });
        }
    }
}
