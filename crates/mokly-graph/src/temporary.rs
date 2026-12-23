//! Transient props share composition and resource checks without changing saved views.

use std::sync::Arc;

use mokly_html::composition::Composed;
use mokly_html::error::{self, HtmlError};
use mokly_model::catalogue::EntryContent;
use mokly_model::controls;
use mokly_model::data::Props;
use mokly_model::diagnostic::{AuthoringKind, Context};
use mokly_model::fixed;
use mokly_model::instance_edits::InstanceEdits;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use mokly_model::validation::PropValidator;

use crate::cache::Artifact;
use crate::closure::{Closure, ClosureBuilder};
use crate::document_composition;
use crate::error::{GraphError, Result, absent_route, invalid};
use crate::session::Session;
use crate::session_render::with_closure_warnings;
use crate::types::TemporaryDocument;
use crate::validation;
use crate::workers::ArtifactWorker;

/// Render one view with validated transient props through the catalogue's document
/// pipeline. Its fragments use the shared memo cache under the normal fragment key, and
/// saved props can reuse a successful cached saved document.
pub(crate) fn render(
    session: &Session,
    route: &str,
    props: &Props,
    instances: &InstanceEdits,
) -> Result<TemporaryDocument> {
    let job = PropsJob {
        session,
        props,
        instances,
    };
    let artifact = session.state.workers.document(route, &job)?;
    if let Some(warning) = artifact
        .document
        .as_ref()
        .and_then(Composed::story_render_failure)
    {
        return Err(GraphError::Html {
            source: HtmlError::Runtime {
                source: RuntimeDiagnostic {
                    code: RuntimeCode::Render,
                    message: warning.message.clone(),
                },
            },
        });
    }
    let rendered = Rendered {
        session,
        artifact: artifact.clone(),
    };
    let closure = session.state.workers.closure(route, &rendered)?;
    let artifact = with_closure_warnings(artifact, &closure);
    Ok(TemporaryDocument { artifact, closure })
}

struct PropsJob<'a> {
    session: &'a Session,
    props: &'a Props,
    instances: &'a InstanceEdits,
}

impl ArtifactWorker for PropsJob<'_> {
    fn artifact(&self, route: &str) -> Result<Arc<Artifact>> {
        let plan = self
            .session
            .state
            .plans
            .get(route)
            .ok_or_else(|| absent_route(route))?;
        let mut entry = self.session.state.catalogue.model.entries[plan.entry].clone();
        let visual = match &mut entry.content {
            EntryContent::Screen { visual, .. } | EntryContent::Component { visual, .. } => visual,
            _ => {
                return Err(invalid(
                    route,
                    fixed!("temporary props require a screen or component"),
                ));
            }
        };
        let context = Context {
            entry: entry.metadata.path.clone(),
            variant: entry
                .metadata
                .variant_of
                .as_ref()
                .and_then(|_| entry.metadata.path.rsplit('/').next())
                .map(str::to_owned),
            kind: if entry.metadata.source.export.is_some() {
                AuthoringKind::JavaScript
            } else {
                AuthoringKind::Html
            },
        };
        let props =
            serde_json::to_value(self.props).expect("props contain only JSON data and string keys");
        let validator = self
            .session
            .state
            .catalogue
            .prop_validators
            .get(&entry.metadata.path)
            .ok_or_else(|| GraphError::Html {
                source: HtmlError::Internal(error::InternalError::MissingPropValidator {
                    entry: entry.metadata.path.clone(),
                }),
            })?;
        if let Err(source) = validator.validate(&props, &context) {
            return Err(GraphError::Html {
                source: HtmlError::Props { source },
            });
        }
        let schema =
            serde_json::to_value(controls::with_bounds(&visual.prop_schema, &visual.controls))
                .expect("control bounds preserve the JSON prop schema types");
        let validator = match PropValidator::compile(&schema, &context) {
            Ok(validator) => validator,
            Err(source) => {
                return Err(GraphError::Html {
                    source: HtmlError::Props { source },
                });
            }
        };
        if let Err(source) = validator.validate(&props, &context) {
            return Err(GraphError::Html {
                source: HtmlError::Props { source },
            });
        }
        if self.instances.is_empty()
            && &visual.props == self.props
            && let Some(artifact) = self.session.state.cache.get(&plan.key)
            && artifact
                .document
                .as_ref()
                .and_then(Composed::story_render_failure)
                .is_none()
        {
            return Ok(artifact);
        }
        visual.props = self.props.clone();
        let edits = Some(self.instances).filter(|edits| !edits.is_empty());
        document_composition::document(self.session, plan, &entry, None, edits)
    }

    fn closure_job(&self, route: &str) -> Result<Closure> {
        let artifact = self.artifact(route)?;
        let document = artifact
            .document
            .as_ref()
            .expect("temporary document artifacts carry their composed tree");
        validation::links(self.session, &document.links)?;
        self.session.preview_walker().collect(
            route,
            &document.tree,
            &document.resources,
            self.session.viewer_fonts(route),
        )
    }
}

struct Rendered<'a> {
    session: &'a Session,
    artifact: Arc<Artifact>,
}

impl ArtifactWorker for Rendered<'_> {
    fn artifact(&self, _route: &str) -> Result<Arc<Artifact>> {
        Ok(self.artifact.clone())
    }
    fn closure_job(&self, route: &str) -> Result<Closure> {
        let document = self
            .artifact
            .document
            .as_ref()
            .expect("temporary document artifacts carry their composed tree");
        validation::links(self.session, &document.links)?;
        self.session.preview_walker().collect(
            route,
            &document.tree,
            &document.resources,
            self.session.viewer_fonts(route),
        )
    }
}
