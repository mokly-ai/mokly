//! A view is validated without a document read only after every kept input is proven.

use std::sync::atomic::Ordering;

use mokly_graph::closure::ClosureBuilder;
use mokly_graph::head_validation::{ClosureProof, HeadProof};
use mokly_graph::workers::ValidatedView;

use crate::validation_facts::Read;
use crate::validation_head::Head;
use crate::validation_reads::Kept;

impl Head {
    /// Prove the link reads, then the closure walk, then adopt the kept document checks.
    /// When the bound clears the kept facts during the proof, the view needs its document.
    pub(crate) fn kept_view(&self, route: &str, builder: &dyn ClosureBuilder) -> HeadProof {
        let unknown = HeadProof::Read(ClosureProof::Unknown);
        let (Some(key), Some(arena)) = (self.key(route), self.previous) else {
            return unknown;
        };
        let kept = Kept { arena, route, key };
        let copied = self
            .resident
            .with_optional([Some(arena), None], |[previous, _]| {
                let previous = previous?;
                let fact = previous.fact(route, key)?;
                let outputs = previous.outputs(route, key)?;
                let links: Vec<_> = outputs.reads.iter().map(|read| Read::step(read)).collect();
                Some((links, fact.walk(), fact.checks.clone()?))
            });
        let Some((links, steps, checks)) = copied else {
            return unknown;
        };
        let inputs = self.inputs();
        if !inputs.prove(kept, &links, builder) {
            return unknown;
        }
        if !inputs.prove(kept, &steps, builder) {
            return HeadProof::Read(ClosureProof::Changed);
        }
        if !self.generation.adopt_validation(route, &checks) {
            return unknown;
        }
        let proven =
            self.resident
                .with_optional([Some(arena), self.current], |[previous, current]| {
                    let previous = previous?;
                    let fact = previous.fact(route, key)?;
                    let outputs = previous.outputs(route, key)?;
                    if let Some(current) = current {
                        current.keep(route, &fact);
                        current.keep_outputs(route, &outputs);
                    }
                    let view = ValidatedView {
                        route: route.into(),
                        anchors: outputs.anchors.clone(),
                        links: outputs.links.clone(),
                        closure: fact.closure.files.clone(),
                        warnings: outputs
                            .warnings
                            .iter()
                            .chain(&fact.closure.warnings)
                            .cloned()
                            .collect(),
                    };
                    Some((view, outputs.usage.clone()))
                });
        let Some((view, usage)) = proven else {
            return unknown;
        };
        self.documents.fetch_add(1, Ordering::Relaxed);
        self.reused.fetch_add(1, Ordering::Relaxed);
        self.forward(route, Some(usage));
        HeadProof::Kept(view)
    }
}
