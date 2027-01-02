//! Static base preparation checks input evidence before admitting document callbacks.

use std::sync::Arc;

use mokly_compare::base_render::{BasePreparationError, BasePreparationResult, PreparedBase};
use mokly_compare::error::{Error, Result};
use mokly_graph::error::{GraphError, InternalError};
use mokly_graph::types::RenderGeneration;
use mokly_static::error;
use mokly_static::fingerprint::InputTree;

use crate::base_render_admission::BaseRenderAdmission;

pub(super) struct StaticBase {
    pub(super) inputs: Arc<dyn InputTree>,
}

impl BaseRenderAdmission for StaticBase {
    fn admit(
        &self,
        generation: Arc<dyn RenderGeneration>,
        scripts_off: bool,
    ) -> BasePreparationResult {
        self.check()
            .map_err(|source| BasePreparationError::new(scripts_off, source))?;
        Ok(PreparedBase {
            generation,
            prefetch: None,
            scripts_off,
            freshness: None,
        })
    }

    fn check(&self) -> Result<()> {
        match self
            .inputs
            .verify()
            .and_then(|()| self.inputs.verify_base())
        {
            Ok(()) => Ok(()),
            Err(error::Error::InputsChanged { path }) => Err(Error::Graph {
                source: GraphError::InputsChanged { path },
            }),
            Err(error::Error::BaseChanged { path }) => Err(Error::Graph {
                source: GraphError::base_changed(path),
            }),
            Err(source) => Err(Error::Graph {
                source: GraphError::Internal(InternalError::Provider {
                    source: Box::new(source),
                }),
            }),
        }
    }
}

#[cfg(test)]
#[path = "_tests_/changes_static_tests.rs"]
mod changes_static_tests;
