//! Retain generated CSS and every generated asset digest without source-root revisits.

use std::collections::{BTreeMap, BTreeSet};
use std::io::{Read, Write};
use std::mem;
use std::sync::{Arc, Mutex, MutexGuard};

use flate2::Compression;
use flate2::read::ZlibDecoder;
use flate2::write::ZlibEncoder;
use mokly_graph::capture_window::CaptureConsumer;
use mokly_graph::error::{GraphError, Result};
use mokly_graph::types::RenderGeneration;
use mokly_graph::workers::ComparisonTask;
use mokly_model::{material, namespace};

use crate::capture_error::{self, CaptureResult};
use crate::capture_weight::Budget;

/// Generated-route digest and optional compressed CSS bytes.
pub(crate) struct EncodedResource {
    /// Exact source digest, including a validated missing-resource result.
    pub(crate) digest: Option<String>,
    content: Content,
}

enum Content {
    Asset,
    Style(Option<Arc<[u8]>>),
}

impl EncodedResource {
    fn style(bytes: Option<Vec<u8>>) -> capture_error::Result<Self> {
        let Some(bytes) = bytes else {
            return Ok(Self {
                digest: None,
                content: Content::Style(None),
            });
        };
        let mut encoder = ZlibEncoder::new(Vec::new(), Compression::fast());
        encoder.write_all(&bytes).capture()?;
        Ok(Self {
            digest: Some(material::digest(&bytes)),
            // This copies into an exact-size buffer and frees the encoder's spare
            // capacity so the kept memory matches the charge.
            content: Content::Style(Some(encoder.finish().capture()?.into())),
        })
    }
    /// Whether reads can replay CSS, including a missing stylesheet.
    pub(crate) fn retains_bytes(&self) -> bool {
        matches!(self.content, Content::Style(_))
    }
    /// Compressed CSS payload length; opaque assets retain only their digests.
    pub(crate) fn encoded_bytes(&self) -> usize {
        match &self.content {
            Content::Style(Some(bytes)) => bytes.len(),
            _ => 0,
        }
    }
    fn retained_bytes(&self) -> usize {
        mem::size_of::<Self>()
            + self.digest.as_ref().map_or(0, String::capacity)
            + self.encoded_bytes()
    }
    /// Restore captured CSS bytes without a source-side compiler.
    pub(crate) fn read(&self) -> Option<Vec<u8>> {
        let Content::Style(Some(encoded)) = &self.content else {
            return None;
        };
        let mut bytes = Vec::new();
        ZlibDecoder::new(encoded.as_ref())
            .read_to_end(&mut bytes)
            .expect("the private capture decompresses CSS encoded in memory");
        Some(bytes)
    }
}

struct Tasks<'a> {
    source: &'a dyn RenderGeneration,
    state: Mutex<State>,
}

struct State {
    /// Keep the original strings so their capacities still count toward the capture.
    routes: Vec<String>,
    completed: BTreeMap<usize, (String, Result<EncodedResource>)>,
}

impl Tasks<'_> {
    fn lock(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(|error| error.into_inner())
    }

    fn read(&self, route: &str) -> Result<EncodedResource> {
        if route.starts_with("styles/") || route.to_ascii_lowercase().ends_with(".css") {
            if let Some(kept) = self.source.kept_stylesheet(route) {
                return Ok(EncodedResource {
                    digest: Some(kept.digest),
                    content: Content::Style(Some(kept.encoded)),
                });
            }
            capture_error::graph(EncodedResource::style(self.source.resource(route)?))
        } else {
            Ok(EncodedResource {
                digest: self.source.resource_digest(&namespace::generated(route))?,
                content: Content::Asset,
            })
        }
    }
}

impl ComparisonTask for Tasks<'_> {
    fn run(&self, index: usize) {
        let route = mem::take(&mut self.lock().routes[index]);
        let resource = self.read(&route);
        self.lock().completed.insert(index, (route, resource));
    }
}

/// Retain resources in route order and keep waiting results in their window slots.
struct Consumer<'a> {
    tasks: &'a Tasks<'a>,
    count: usize,
    next: usize,
    reported: BTreeSet<usize>,
    budget: &'a mut Budget,
    reclaim: &'a mut dyn FnMut(usize),
    resources: BTreeMap<String, EncodedResource>,
    failure: Option<GraphError>,
}

impl CaptureConsumer for Consumer<'_> {
    fn admit(&mut self, index: usize) -> bool {
        self.failure.is_none() && index < self.count
    }

    fn complete(&mut self, index: usize) -> bool {
        if self.failure.is_some() || index < self.next {
            return true;
        }
        self.reported.insert(index);
        while self.reported.remove(&self.next) {
            let completed = self.tasks.lock().completed.remove(&self.next);
            let Some((route, result)) = completed else {
                break;
            };
            let resource = match result {
                Ok(resource) => resource,
                Err(error) => {
                    self.failure = Some(error);
                    return true;
                }
            };
            if self
                .budget
                .retain(256 + route.capacity() + resource.retained_bytes())
            {
                (self.reclaim)(self.budget.remaining());
                self.resources.insert(route, resource);
            }
            self.next += 1;
        }
        index < self.next
    }
}

/// Capture generated facts for one side within its byte budget.
pub(crate) fn capture(
    source: &dyn RenderGeneration,
    budget: &mut Budget,
    reclaim: &mut dyn FnMut(usize),
) -> Result<BTreeMap<String, EncodedResource>> {
    let routes = source.resource_routes();
    if routes.is_empty() {
        return Ok(BTreeMap::new());
    }
    let count = routes.len();
    let tasks = Tasks {
        source,
        state: Mutex::new(State {
            routes,
            completed: BTreeMap::new(),
        }),
    };
    let mut consumer = Consumer {
        tasks: &tasks,
        count,
        next: 0,
        reported: BTreeSet::new(),
        budget,
        reclaim,
        resources: BTreeMap::new(),
        failure: None,
    };
    source.schedule_capture_window(&tasks, &mut consumer);
    match consumer.failure {
        Some(error) => Err(error),
        None => Ok(consumer.resources),
    }
}

#[cfg(test)]
#[path = "_tests_/capture_styles_tests.rs"]
mod capture_styles_tests;
