//! Memoized JavaScript fragment renders share the bounded artifact cache.

use std::sync::Arc;

use mokly_html::error::Result;
use mokly_html::fragment::{Fragment, FragmentRenderer, FragmentRequest, RenderKind};
use mokly_model::material::props_key;

use crate::cache::Artifact;
use crate::cache_handle::RenderCacheHandle;
use crate::key::{NodeKind, key};
use crate::render_inputs::RenderKeys;
use crate::requests::{MemoryRequests, Requests};

/// Adapter around one sidecar bundle generation; consume through `dyn FragmentRenderer`.
/// A component fragment key covers the render input key of the handle's entry module,
/// the handle, effective entry and saved slots, props, render kind, viewport, scheme,
/// ignore scope, and supplied slots. The cache handle controls sharing across sides.
/// A page key covers the render input key and handle.
pub struct MemoFragments {
    /// Render input keys of the bundle's entry modules.
    pub keys: Arc<RenderKeys>,
    /// The actual sidecar rendering boundary.
    pub renderer: Arc<dyn FragmentRenderer>,
    /// The generation's handle on the shared byte-bounded process cache.
    pub cache: RenderCacheHandle,
    flights: Arc<dyn Requests>,
}

impl MemoFragments {
    /// Bind a provider to one immutable sidecar generation and its render input keys.
    pub fn new(
        keys: Arc<RenderKeys>,
        renderer: Arc<dyn FragmentRenderer>,
        cache: RenderCacheHandle,
    ) -> Self {
        Self {
            keys,
            renderer,
            cache,
            flights: Arc::new(MemoryRequests::default()),
        }
    }
}

impl FragmentRenderer for MemoFragments {
    fn record_served(&self, request: &FragmentRequest) {
        self.renderer.record_served(request);
    }
    fn render(&self, request: &FragmentRequest) -> Result<Fragment> {
        let props = props_key(&request.props);
        let axes = format!(
            "{:?}/{:?}/{:?}/{}",
            request.kind, request.viewport, request.color_scheme, request.ignore_enabled
        );
        let slots = request
            .slots
            .iter()
            .map(|(name, token)| format!("{name}:{token}"))
            .collect::<Vec<_>>()
            .join("\n");
        let mut effective = format!(
            "{}\n{}\n{:?}",
            request.entry_path, request.entry_title, request.saved_slots
        );
        if !request.instance_edits.is_empty() {
            effective.push_str(&format!("\n{:?}", request.instance_edits));
        }
        let inputs = self.keys.handle(&request.handle).0.as_bytes();
        let key = if matches!(&request.kind, RenderKind::Page) {
            key(
                NodeKind::Fragment,
                &[inputs, b"page", request.handle.as_bytes()],
            )
        } else {
            key(
                NodeKind::Fragment,
                &[
                    inputs,
                    request.handle.as_bytes(),
                    effective.as_bytes(),
                    props.as_bytes(),
                    axes.as_bytes(),
                    slots.as_bytes(),
                ],
            )
        };
        let flight = self.flights.acquire(&key);
        {
            let _guard = flight.lock().unwrap_or_else(|error| error.into_inner());
            if let Some(artifact) = self.cache.get(&key)
                && let Some(fragment) = &artifact.fragment
            {
                Ok(fragment.clone())
            } else {
                let fragment = self.renderer.render(request)?;
                if fragment.story_failure.is_none() {
                    self.cache.insert(
                        key.clone(),
                        Arc::new(Artifact {
                            bytes: Vec::new(),
                            document: None,
                            fragment: Some(fragment.clone()),
                            content_type: "text/html; charset=utf-8".into(),
                        }),
                    );
                }
                Ok(fragment)
            }
        }
    }
}

#[cfg(test)]
#[path = "_tests_/fragment_request_tests.rs"]
mod fragment_request_tests;

#[cfg(test)]
#[path = "_tests_/overlap_root/mod.rs"]
mod overlap_root_tests;
