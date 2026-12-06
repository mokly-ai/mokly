//! Retain base usage as bounded, per-route records until detail projection.

use std::borrow::Cow;
use std::collections::BTreeMap;

use mokly_compare::error::{self, Error};
use mokly_compare::projection_workspace::BeforeUsage;
use mokly_model::bounded_json;
use mokly_model::usage::CatalogueUsage;

use crate::comparison_scratch::{Scratch, StoredBytes};
use crate::error::{InternalError, Result};

pub(crate) const BEFORE_USAGE_MEMORY_LIMIT: usize = 8 * 1024 * 1024;

pub(crate) struct UsageStore {
    scratch: Scratch,
    records: BTreeMap<String, StoredBytes>,
}

impl UsageStore {
    pub(crate) fn new(scratch: Scratch) -> Self {
        Self {
            scratch,
            records: BTreeMap::new(),
        }
    }

    pub(crate) fn save(&mut self, route: &str, usage: &CatalogueUsage) -> Result<()> {
        let bytes = match serde_json::to_vec(usage) {
            Ok(bytes) => bytes,
            Err(source) => {
                return Err(InternalError::BeforeUsage {
                    route: route.into(),
                    source,
                }
                .into());
            }
        };
        let record = self.scratch.save(Cow::Owned(bytes))?;
        self.records.insert(route.into(), record);
        Ok(())
    }

    fn read(&self, route: &str) -> Result<Option<CatalogueUsage>> {
        let Some(record) = self.records.get(route) else {
            return Ok(None);
        };
        let bytes = self.scratch.read(record)?;
        match bounded_json::from_slice(&bytes) {
            Ok(usage) => Ok(Some(usage)),
            Err(source) => Err(InternalError::BeforeUsage {
                route: route.into(),
                source,
            }
            .into()),
        }
    }

    pub(crate) fn discard(self) -> Result<()> {
        self.scratch.discard()
    }
}

impl BeforeUsage for UsageStore {
    fn usage(&self, route: &str) -> error::Result<Option<CatalogueUsage>> {
        match self.read(route) {
            Ok(usage) => Ok(usage),
            Err(source) => Err(Error::ViewOutput {
                source: Box::new(source),
            }),
        }
    }
}

#[cfg(test)]
#[path = "_tests_/comparison_usage_tests.rs"]
mod comparison_usage_tests;
