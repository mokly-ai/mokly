//! Bounded authenticated preview bundles with no expired-id table or disk writes.

use std::collections::{BTreeMap, VecDeque};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

use axum::body::Bytes;
use hmac::{Hmac, KeyInit, Mac};
use mokly_model::canonical;
use mokly_model::data::Props;
use mokly_model::namespace::VIEWER_DIRECTORY;
use mokly_model::usage::CatalogueUsage;
use mokly_model::wire_props::{self, ComponentWireProps};
use serde::Serialize;
use sha2::Sha256;

use crate::assets::File;
use crate::backend::PreviewDocument;
use crate::clock::Clock;
use crate::error::{InternalError, Result, ServerError};
use crate::render_request::Rejection;

/// Fields of a successful render alongside the pre-encoded map.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RenderMetadata<'a> {
    render_id: &'a str,
    revision: u64,
    preview_url: String,
    props: ComponentWireProps,
    usage: CatalogueUsage,
}

/// A temporary bundle with its exact HTTP response and admission size.
#[derive(Debug)]
pub struct PreparedPreview {
    id: String,
    files: BTreeMap<String, File>,
    bytes: usize,
    /// Exact response body charged to the preview budget.
    pub(crate) response: Bytes,
}

/// Preview lookup distinguishes authenticated expiry from foreign ids.
pub enum Lookup {
    /// Exact retained file.
    File(File),
    /// Valid id whose bundle expired or was evicted.
    Expired,
    /// Malformed id, foreign id, or absent path.
    Missing,
}

/// Stateful preview memory boundary.
#[cfg_attr(test, unimock::unimock(api = PreviewStoreMock))]
pub trait PreviewStore: Send + Sync {
    /// Allocate an id and encode the response without locking retained bundles.
    fn prepare(
        &self,
        preview: PreviewDocument,
        props: &Props,
        revision: u64,
    ) -> Result<PreparedPreview>;
    /// Admit the measured bundle atomically and return the prepared response.
    fn insert(&self, preview: PreparedPreview) -> std::result::Result<Bytes, Rejection>;
    /// Resolve only a file of this exact authenticated bundle.
    fn get(&self, id: &str, path: &str) -> Lookup;
    /// Release all transient bytes during shutdown.
    fn clear(&self);
}

struct Bundle {
    id: String,
    created: u64,
    bytes: usize,
    files: BTreeMap<String, File>,
}
#[derive(Default)]
struct State {
    bundles: VecDeque<Bundle>,
    bytes: usize,
}

/// Sixteen bundles and 32 MiB, retained for at most five minutes.
pub struct MemoryPreviews {
    /// Injected monotonic time.
    pub clock: Arc<dyn Clock>,
    /// Per-process HMAC key, separate from the render capability token.
    pub secret: String,
    max_bytes: usize,
    next: AtomicU64,
    state: Mutex<State>,
}

impl MemoryPreviews {
    /// Create an empty bounded store.
    pub fn new(clock: Arc<dyn Clock>, secret: String) -> Self {
        Self::with_byte_limit(clock, secret, MAX_BYTES)
    }

    /// Create a store with an explicit byte budget.
    pub(crate) fn with_byte_limit(clock: Arc<dyn Clock>, secret: String, max_bytes: usize) -> Self {
        Self {
            clock,
            secret,
            max_bytes,
            next: AtomicU64::new(0),
            state: Mutex::new(State::default()),
        }
    }

    fn next_id(&self) -> Result<String> {
        let Ok(previous) = self
            .next
            .fetch_update(Ordering::Relaxed, Ordering::Relaxed, |next| {
                next.checked_add(1)
            })
        else {
            return Err(ServerError::PreviewCapacity);
        };
        let nonce = format!("{:016x}", previous + 1);
        let tag = self.tag(&nonce).ok_or(ServerError::PreviewCapacity)?;
        Ok(format!("{nonce}-{tag}"))
    }
    fn tag(&self, nonce: &str) -> Option<String> {
        let Ok(mut mac) = Hmac::<Sha256>::new_from_slice(self.secret.as_bytes()) else {
            return None;
        };
        mac.update(nonce.as_bytes());
        Some(
            mac.finalize()
                .into_bytes()
                .iter()
                .map(|byte| format!("{byte:02x}"))
                .collect(),
        )
    }
    fn valid(&self, id: &str) -> bool {
        let Some((nonce, tag)) = id.split_once('-') else {
            return false;
        };
        nonce.len() == 16
            && nonce.bytes().all(|b| b.is_ascii_hexdigit())
            && self.tag(nonce).as_deref() == Some(tag)
    }
}

impl PreviewStore for MemoryPreviews {
    fn prepare(
        &self,
        preview: PreviewDocument,
        props: &Props,
        revision: u64,
    ) -> Result<PreparedPreview> {
        let id = self.next_id()?;
        let metadata = RenderMetadata {
            preview_url: format!(
                "/{VIEWER_DIRECTORY}/components/renders/{id}/{}",
                preview.document
            ),
            render_id: &id,
            revision,
            props: wire_props::encode(props),
            usage: preview.usage,
        };
        let metadata = match canonical::to_string(&metadata) {
            Ok(metadata) => metadata,
            Err(source) => {
                return Err(InternalError::Provider {
                    source: Box::new(source),
                }
                .into());
            }
        };
        let file_bytes = preview.files.iter().fold(0usize, |sum, (path, file)| {
            sum.saturating_add(path.len())
                .saturating_add(file.bytes.len())
                .saturating_add(file.content_type.len())
        });
        let mut response = encode_response(&metadata, preview.elements.as_deref());
        if preview.elements.is_some() && file_bytes.saturating_add(response.len()) > self.max_bytes
        {
            response = encode_response(&metadata, None);
        }
        let bytes = file_bytes.saturating_add(response.len());
        Ok(PreparedPreview {
            id,
            files: preview.files,
            bytes,
            response,
        })
    }

    fn insert(&self, preview: PreparedPreview) -> std::result::Result<Bytes, Rejection> {
        let PreparedPreview {
            id,
            files,
            bytes,
            response,
        } = preview;
        if bytes > self.max_bytes {
            return Err(Rejection::Capacity);
        }
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        let now = self.clock.milliseconds();
        while state
            .bundles
            .front()
            .is_some_and(|bundle| now.saturating_sub(bundle.created) >= 300_000)
            || state.bundles.len() >= 16
            || state.bytes > self.max_bytes - bytes
        {
            let Some(bundle) = state.bundles.pop_front() else {
                break;
            };
            state.bytes -= bundle.bytes;
        }
        state.bytes += bytes;
        state.bundles.push_back(Bundle {
            id,
            created: now,
            bytes,
            files,
        });
        Ok(response)
    }
    fn get(&self, id: &str, path: &str) -> Lookup {
        if !self.valid(id) {
            return Lookup::Missing;
        }
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        let now = self.clock.milliseconds();
        while state
            .bundles
            .front()
            .is_some_and(|bundle| now.saturating_sub(bundle.created) >= 300_000)
        {
            if let Some(bundle) = state.bundles.pop_front() {
                state.bytes -= bundle.bytes;
            }
        }
        let Some(bundle) = state.bundles.iter().find(|bundle| bundle.id == id) else {
            return Lookup::Expired;
        };
        bundle
            .files
            .get(path)
            .cloned()
            .map_or(Lookup::Missing, Lookup::File)
    }
    fn clear(&self) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        state.bundles.clear();
        state.bytes = 0;
    }
}

/// Insert the canonical map as the first field of the canonical metadata object.
fn encode_response(metadata: &str, map: Option<&[u8]>) -> Bytes {
    let map = map.map_or(b"null".as_slice(), |json| {
        json.strip_suffix(b"\n").unwrap_or(json)
    });
    let mut response = Vec::with_capacity(metadata.len() + map.len() + b"{\"elements\":".len());
    response.extend_from_slice(b"{\"elements\":");
    response.extend_from_slice(map);
    response.push(b',');
    response.extend_from_slice(&metadata.as_bytes()[1..]);
    response.into()
}

#[cfg(test)]
#[path = "_tests_/preview_tests.rs"]
mod preview_tests;
/// Existing total byte budget for temporary preview bundles and their metadata.
pub(crate) const MAX_BYTES: usize = 32 * 1024 * 1024;
