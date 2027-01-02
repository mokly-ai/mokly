//! Render sidecar calls into the authenticated fragment contract.

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;
use std::sync::Arc;

use mokly_html::error::{HtmlError, InternalError};
use mokly_html::fragment::StyleAttribution;
use mokly_html::fragment::{
    Fragment, FragmentMarker, FragmentMarkerKind, FragmentRenderer, FragmentRequest, OwnedStyle,
    RenderKind, StoryRenderFailure,
};
use mokly_model::usage::{ComponentInstanceRecord, ComponentSlotRecord};
use mokly_sidecar::pool::SidecarPool;
use mokly_sidecar::render_records::MarkerPayload;
use mokly_sidecar::results::{Render, StoryRender};
use mokly_sidecar::wire::MethodResult;

use crate::error::{RenderError, Result};
use crate::sources::SideTree;
use crate::{render_call, repository_loads, transport_values};

pub(crate) struct Fragments {
    pub(crate) _lease: Option<std::sync::Arc<dyn mokly_catalogue::render_sources::GenerationLease>>,
    pub(crate) pool: Arc<dyn SidecarPool>,
    pub(crate) generation: String,
    pub(crate) source_root: PathBuf,
    pub(crate) tree: Arc<SideTree>,
}

impl FragmentRenderer for Fragments {
    fn record_served(&self, request: &FragmentRequest) {
        self.pool.record_served_render(
            &self.source_root,
            render_call::call(&self.generation, request),
        );
    }
    #[tracing::instrument(name = "render.fragment", skip_all, fields(status = "error"))]
    fn render(&self, request: &FragmentRequest) -> mokly_html::error::Result<Fragment> {
        match self.render_fragment(request) {
            Ok(fragment) => {
                tracing::Span::current().record("status", "ok");
                Ok(fragment)
            }
            Err(source) => {
                let loads = source.sidecar_loads().cloned().unwrap_or_default();
                let failure = match source.diagnostic() {
                    Some(source) => HtmlError::Runtime { source },
                    None => HtmlError::Internal(InternalError::Provider {
                        source: Box::new(source),
                    }),
                };
                Err(failure.with_loads(loads))
            }
        }
    }
}

impl Fragments {
    fn render_fragment(&self, request: &FragmentRequest) -> Result<Fragment> {
        let call = render_call::call(&self.generation, request);
        let result = match self.pool.request(call) {
            Ok(result) => result,
            Err(source) => {
                let failure = RenderError::Sidecar { source };
                repository_loads::observe(
                    failure.sidecar_loads().into_iter().flatten(),
                    &self.tree,
                )?;
                return Err(failure);
            }
        };
        let fragment = Self::result(request, result)?;
        repository_loads::observe(&fragment.repository_loads, &self.tree)?;
        Ok(fragment)
    }

    fn result(request: &FragmentRequest, result: MethodResult) -> Result<Fragment> {
        if matches!(request.kind, RenderKind::Page) {
            let result = result.into_page();
            Ok(Fragment {
                html: result.html,
                resources: result.resources,
                repository_loads: result.repository_loads,
                ..Default::default()
            })
        } else if let MethodResult::StoryRender(story) = result {
            match story {
                StoryRender::Rendered(render) => fragment(render),
                StoryRender::Failed {
                    story_id,
                    name,
                    reason,
                    repository_loads,
                } => Ok(Fragment {
                    story_failure: Some(Box::new(StoryRenderFailure {
                        story_id,
                        name,
                        reason,
                    })),
                    repository_loads,
                    ..Default::default()
                }),
            }
        } else {
            fragment(result.into_render())
        }
    }
}

pub(crate) fn fragment(result: Render) -> Result<Fragment> {
    let mut instances: BTreeMap<String, ComponentInstanceRecord> = BTreeMap::new();
    let mut numbered_instances = BTreeSet::new();
    for instance in &result.instances {
        let record = ComponentInstanceRecord {
            key: instance.key.clone(),
            id: instance.id.clone(),
            component_id: instance.component_path.clone(),
            owner: transport_values::owner(&instance.owner),
            slot_key: instance.slot_key.clone(),
            order: instance.order,
            props: instance.props.clone(),
            props_key: instance.props_key.clone(),
            source: instance.source.as_ref().map(transport_values::source),
        };
        if let Some(previous) = instances.get(&instance.key)
            && previous != &record
        {
            return Err(RenderError::Input {
                key: instance.key.clone(),
            });
        }
        if instance.numbered {
            numbered_instances.insert(instance.key.clone());
        }
        instances.insert(instance.key.clone(), record);
    }
    let mut slots: BTreeMap<String, ComponentSlotRecord> = BTreeMap::new();
    for slot in &result.slots {
        let record = ComponentSlotRecord {
            key: slot.key.clone(),
            instance_key: slot.instance_key.clone(),
            name: slot.name.clone(),
            owner: transport_values::owner(&slot.owner),
            source_slot_key: slot.source_slot_key.clone(),
        };
        if let Some(previous) = slots.get(&slot.key)
            && previous != &record
        {
            return Err(RenderError::Input {
                key: slot.key.clone(),
            });
        }
        slots.insert(slot.key.clone(), record);
    }
    let mut markers = Vec::new();
    for marker in result.markers {
        let kind = match marker.payload {
            MarkerPayload::Output => FragmentMarkerKind::Output,
            MarkerPayload::Instance { key } => FragmentMarkerKind::Instance { key },
            MarkerPayload::Slot { key } => FragmentMarkerKind::Slot { key },
            MarkerPayload::Ignore { material_key } => FragmentMarkerKind::Ignore { material_key },
            MarkerPayload::Link { to } => FragmentMarkerKind::Link { to },
        };
        markers.push(FragmentMarker {
            id: marker.id,
            parent_id: marker.parent_id,
            kind,
        });
    }
    Ok(Fragment {
        story_failure: None,
        html: result.html,
        markers,
        instances: instances.into_values().collect(),
        numbered_instances,
        slots: slots.into_values().collect(),
        styles: result
            .styles
            .into_iter()
            .map(|style| OwnedStyle {
                css: style.css,
                owners: style.owners,
                attribution: style.attribution.map(|records| {
                    records
                        .into_iter()
                        .map(|record| StyleAttribution {
                            css: record.css,
                            owners: record.owners,
                        })
                        .collect()
                }),
            })
            .collect(),
        resources: result.resources,
        warnings: Vec::new(),
        repository_loads: result.repository_loads,
    })
}
