//! A recording document store for render-sharing tests.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use mokly_graph::cache::{Artifact, MemoryCache, RenderCache};
use mokly_graph::document_store::{DocumentStore, OfferOutcome, ReadOutcome, StoreKey, StoreStats};
use mokly_graph::key::NodeKey;

#[derive(Default)]
pub(crate) struct StoreDouble {
    offers: Mutex<Vec<(StoreKey, NodeKey)>>,
    documents: Mutex<BTreeMap<StoreKey, Arc<Artifact>>>,
    loads: Mutex<Vec<StoreKey>>,
}

impl StoreDouble {
    pub(crate) fn flush(&self, cache: &MemoryCache) {
        let offers = self.offers.lock().unwrap().clone();
        let mut documents = self.documents.lock().unwrap();
        for (key, node) in offers {
            if let Some(document) = cache.get(&node) {
                documents.insert(key, document);
            }
        }
    }

    pub(crate) fn reset_loads(&self) {
        self.loads.lock().unwrap().clear();
    }

    pub(crate) fn load_count(&self) -> usize {
        self.loads.lock().unwrap().len()
    }
}

impl DocumentStore for StoreDouble {
    fn identity(&self) -> Option<String> {
        Some("native-build".into())
    }

    fn contains(&self, key: &StoreKey) -> bool {
        self.documents.lock().unwrap().contains_key(key)
    }

    fn load(&self, key: &StoreKey) -> ReadOutcome {
        self.loads.lock().unwrap().push(key.clone());
        self.documents
            .lock()
            .unwrap()
            .get(key)
            .cloned()
            .map_or(ReadOutcome::Miss, ReadOutcome::Hit)
    }

    fn offer(&self, key: StoreKey, document: NodeKey) -> OfferOutcome {
        self.offers.lock().unwrap().push((key, document));
        OfferOutcome::Queued
    }

    fn stats(&self) -> StoreStats {
        StoreStats::default()
    }

    fn stop(&self) {}
}
