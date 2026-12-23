//! One composition pipeline for saved catalogue views and transient prop renders.

use std::sync::Arc;

use mokly_html::composition::ComposeRequest;
use mokly_html::error::HtmlError;
use mokly_html::prepared_root::PreparedRoot;
use mokly_model::axes::Viewport;
use mokly_model::catalogue::{EntryContent, ModelEntry};
use mokly_model::instance_edits::InstanceEdits;

use crate::cache::Artifact;
use crate::error::{GraphError, Result};
use crate::session::Session;
use crate::stylesheet_routes::linked_resource;
use crate::types::DocumentPlan;
use crate::{markdown_links, rendering, stylesheet_links};

pub(crate) fn document(
    session: &Session,
    plan: &DocumentPlan,
    entry: &ModelEntry,
    prepared: Option<PreparedRoot>,
    instance_edits: Option<&InstanceEdits>,
) -> Result<Arc<Artifact>> {
    let route = plan.route.as_str();
    let mut composed = if matches!(entry.content, EntryContent::Document { .. }) {
        let resolver = markdown_links::Resolver {
            tree: session.state.tree.clone(),
            config: &session.state.config,
            catalogue: &session.state.catalogue,
            entry,
            route,
            policy: session.state.policy.as_ref(),
        };
        rendering::markdown(&session.state.catalogue, entry, plan, &resolver)?
    } else {
        let request = ComposeRequest {
            instance_edits,
            ..request(session, plan, entry)
        };
        let result = match prepared {
            Some(prepared) => session.state.composer.compose_prepared(&request, prepared),
            None => session.state.composer.compose(&request),
        };
        match result {
            Ok(composed) => composed,
            Err(source) => {
                return Err(GraphError::Html {
                    source: HtmlError::Route {
                        route: route.into(),
                        source: Box::new(source),
                    },
                });
            }
        }
    };
    if plan.viewport.is_some() && composed.story_render_failure().is_none() {
        let module_links = plan.stylesheets.iter().filter(|href| {
            linked_resource(&session.state.resources, route, href)
                .is_some_and(|resource| !resource.root.local_css && resource.asset.is_none())
        });
        let config = &session.state.config;
        let hrefs = stylesheet_links::links(
            &stylesheet_links::LinkInput {
                matchers: &session.state.matchers,
                config,
                part: config.part_index_for_root(entry.metadata.root_index),
                path: &entry.metadata.path,
                route,
                scheme: plan.color_scheme,
                components: &composed.components,
                inputs: &session.state.inputs,
                resources: &session.state.resources,
            },
            module_links,
        );
        stylesheet_links::install(&mut composed.tree, &hrefs);
    }
    rendering::finish(composed, plan, entry, &session.state.catalogue)
}

pub(crate) fn request<'a>(
    session: &'a Session,
    plan: &DocumentPlan,
    entry: &'a ModelEntry,
) -> ComposeRequest<'a> {
    ComposeRequest {
        catalogue: &session.state.catalogue,
        entry,
        viewport: plan.viewport.unwrap_or(Viewport::Desktop),
        color_scheme: plan.color_scheme,
        stylesheets: plan.stylesheets.clone(),
        instance_edits: None,
    }
}
