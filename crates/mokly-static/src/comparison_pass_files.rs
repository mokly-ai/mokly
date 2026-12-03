//! Stage before documents and keep the compact facts needed to finish their generation.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_compare::comparison_types::ComparisonResult;
use mokly_graph::cache::Artifact;
use mokly_graph::types::RenderGeneration;
use mokly_html::embeds;
use mokly_model::namespace;
use mokly_model::public_detail::EntryDetailV4;

use crate::comparison_deferred::DeferredDocuments;
use crate::comparison_embeds::EmbeddedDocuments;
use crate::comparison_facts::DocumentFacts;
use crate::comparison_files::{generated_snapshot_path, same_document, write_resources};
use crate::comparison_usage::{BEFORE_USAGE_MEMORY_LIMIT, UsageStore};
use crate::error::{Error, InternalError, Result};
use crate::stage_writer::{PendingComparison, StageWriter};

pub(crate) struct BeforeFiles {
    generation: Arc<dyn RenderGeneration>,
    pending: PendingComparison,
    deferred: DeferredDocuments,
    embedded: EmbeddedDocuments,
    equal: BTreeSet<String>,
    pub(crate) usage: UsageStore,
}

impl BeforeFiles {
    pub(crate) fn new(writer: &StageWriter, generation: Arc<dyn RenderGeneration>) -> Result<Self> {
        let pending = writer.comparison()?;
        let usage = UsageStore::new(pending.scratch(".before-usage", BEFORE_USAGE_MEMORY_LIMIT));
        Ok(Self {
            deferred: pending.deferred_documents(),
            pending,
            embedded: EmbeddedDocuments::new(),
            generation,
            equal: BTreeSet::new(),
            usage,
        })
    }

    pub(crate) fn write(&mut self, route: &str, artifact: &Artifact, equal: bool) -> Result<()> {
        self.pending.checkpoint()?;
        let (route, plan) = self
            .generation
            .plans()
            .get_key_value(route)
            .ok_or_else(|| Error::Invalid { path: route.into() })?;
        let document = artifact.document.as_ref().ok_or_else(|| Error::Invalid {
            path: route.clone(),
        })?;
        if !equal || embeds::holds_embed_markup(&document.tree) {
            self.embedded.collect(
                self.generation.plans(),
                &namespace::generated(route),
                &document.tree,
            );
        }
        if plan.viewport.is_some() && !equal {
            self.usage.save(route, &document.usage)?;
        }
        if equal {
            self.equal.insert(route.clone());
            self.deferred.save(route, &artifact.bytes)
        } else {
            self.pending
                .write(&generated_snapshot_path(route), &artifact.bytes)
        }
    }

    pub(crate) fn close(
        self,
        result: &ComparisonResult,
        details: &mut BTreeMap<String, EntryDetailV4>,
        removed: &BTreeMap<String, EntryDetailV4>,
    ) -> Result<PendingComparison> {
        let Self {
            generation,
            mut pending,
            deferred,
            mut embedded,
            equal,
            usage,
        } = self;
        usage.discard()?;
        let facts = DocumentFacts::new(result);
        for route in equal {
            let plan = generation
                .plans()
                .get(&route)
                .ok_or(InternalError::IncompleteDocuments)?;
            let entry = &generation.catalogue().model.entries[plan.entry];
            let path = &entry.metadata.path;
            if removed.contains_key(path)
                || !same_document(
                    result.after.as_ref(),
                    entry,
                    details.get_mut(path),
                    plan,
                    facts.same_document(&route),
                )
            {
                embedded.require(route);
            }
        }
        write_resources(generation.as_ref(), &mut embedded, &mut pending)?;
        deferred.write_embedded(&embedded, &mut pending)?;
        Ok(pending)
    }

    pub(crate) fn discard(self) -> Result<()> {
        self.deferred.discard()?;
        self.usage.discard()?;
        self.pending.discard()
    }
}
