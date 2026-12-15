//! Complete-validation facts retain original failure, warning, and namespace order.

use std::collections::{BTreeMap, BTreeSet};

use mokly_catalogue::diagnostic::{Warning, normalize_warnings};

use crate::error::{GraphError, Result};
use crate::route_inventory::RouteInventory;
use crate::session::Session;
use crate::validation;
use crate::workers::ValidatedView;

/// Build's retained evidence contains no catalogue-wide parsed tree set.
#[derive(Clone, Debug, Default)]
pub struct RenderSummary {
    /// Rendered documents, excluding use cases.
    pub documents: usize,
    /// Sorted unique diagnostics from preparation and composition.
    pub warnings: Vec<Warning>,
    /// Complete authored resource closure for the generation.
    pub closure: BTreeSet<String>,
}

/// Accumulate per-view facts for one generation's closing validation.
pub struct Summary<'a> {
    session: &'a Session,
    pub(crate) value: RenderSummary,
    failures: Vec<(String, GraphError)>,
    views: BTreeMap<String, ValidatedView>,
}

impl Session {
    /// Start a summary for the generation's planned routes.
    pub fn validation_summary(&self) -> Summary<'_> {
        Summary {
            session: self,
            value: RenderSummary {
                documents: self.state.plans.len(),
                warnings: self.state.catalogue.warnings.clone(),
                ..Default::default()
            },
            failures: Vec::new(),
            views: BTreeMap::new(),
        }
    }
}

impl Summary<'_> {
    /// Record one planned route's result. Supply each planned route once, in any order.
    pub fn record_view(&mut self, route: &str, result: Result<ValidatedView>) {
        match result {
            Ok(view) => {
                self.value.closure.extend(view.closure.clone());
                self.value.warnings.extend(view.warnings.clone());
                self.views.insert(view.route.clone(), view);
            }
            Err(source) => self.failures.push((route.to_owned(), source)),
        }
    }

    /// Close validation before publishing any of its provisional view results.
    pub fn finish(mut self) -> Result<(RenderSummary, BTreeMap<String, ValidatedView>)> {
        let failures: Vec<_> = if self.failures.is_empty() {
            self.check().err().into_iter().collect()
        } else {
            self.failures.sort_by(|a, b| a.0.cmp(&b.0));
            self.failures
                .into_iter()
                .map(|(_, failure)| failure)
                .collect()
        };
        if !failures.is_empty() {
            self.value
                .warnings
                .truncate(self.session.state.catalogue.warnings.len());
            self.value
                .warnings
                .extend(self.views.into_values().flat_map(|view| view.warnings));
            return Err(GraphError::Attempt {
                failures,
                warnings: self.value.warnings,
            });
        }
        normalize_warnings(&mut self.value.warnings);
        Ok((self.value, self.views))
    }

    fn check(&self) -> Result<()> {
        validation::completed(self.session, &self.views)?;
        let mut names = RouteInventory::default();
        for path in &self.value.closure {
            names.insert(path, true)?;
        }
        Ok(())
    }
}
