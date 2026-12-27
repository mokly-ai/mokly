//! Weak route entries share one capture only while requests or responses own it.

use std::sync::{Arc, Weak};

use mokly_content_types::delivered_content_type;
use mokly_graph::types::RenderGeneration;
use mokly_model::namespace::generated;

use crate::asset_streams::{
    AssetOwner, AssetRequest, AssetResult, AssetStreams, AssetVersion, Capture, SharedAsset,
};
use crate::backend::GraphDocuments;
use crate::error::{Result, ServerError};
use crate::validator;
use crate::work_job;

struct Request {
    capture: Arc<Capture>,
    generation: Arc<dyn RenderGeneration>,
    streams: Arc<dyn AssetStreams>,
    route: String,
}

impl GraphDocuments {
    pub(crate) fn reserve_asset(&self, route: &str) -> Box<dyn AssetRequest> {
        let capture = {
            let mut copies = self
                .asset_copies
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            copies.retain(|_, copy| copy.strong_count() > 0);
            match copies.get(route).and_then(Weak::upgrade) {
                Some(capture) => capture,
                None => {
                    let capture = Arc::new(Capture::new());
                    copies.insert(route.into(), Arc::downgrade(&capture));
                    capture
                }
            }
        };
        Box::new(Request {
            capture,
            generation: self.generation.clone(),
            streams: self.streams.clone(),
            route: route.into(),
        })
    }
}

impl AssetRequest for Request {
    fn capture(self: Box<Self>, print: &dyn Fn(&ServerError)) -> AssetResult {
        let failed = |error: ServerError| {
            print(&error);
            Arc::new(error)
        };
        if let Err(source) = self.generation.check_cancelled() {
            return Err(failed(ServerError::Render { source }));
        }
        let result = self
            .capture
            .get_or_init(|| match work_job::caught(|| self.verify()) {
                Ok(version) => Ok(version.map(Arc::new)),
                Err(error) => Err(failed(error)),
            });
        match result {
            Ok(Some(version)) => {
                if let Err(source) = self.generation.check_cancelled() {
                    return Err(failed(ServerError::Render { source }));
                }
                Ok(Some(SharedAsset {
                    version: version.clone(),
                    owner: AssetOwner::Generated {
                        _capture: self.capture.clone(),
                    },
                }))
            }
            Ok(None) => Ok(None),
            Err(error) => Err(error.clone()),
        }
    }
}

impl Request {
    fn verify(&self) -> Result<Option<AssetVersion>> {
        let mut asset = match self.generation.open_asset(&self.route) {
            Ok(Some(asset)) => asset,
            Ok(None) => return Ok(None),
            Err(source) => return Err(ServerError::Render { source }),
        };
        let opened = self
            .streams
            .capture(asset.as_mut(), &delivered_content_type(&self.route))?;
        let digest = match self.generation.resource_digest(&generated(&self.route)) {
            Ok(Some(digest)) => digest,
            Ok(None) => return Err(ServerError::InvalidAssets),
            Err(source) => return Err(ServerError::Render { source }),
        };
        let etag = validator::recorded_digest(&digest)?;
        Ok(Some(AssetVersion::with_tag(opened, etag)))
    }
}
