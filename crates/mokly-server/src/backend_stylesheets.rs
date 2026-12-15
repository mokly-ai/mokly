//! Rendered stylesheet reads with one validator record for each route.

use std::sync::{Arc, Mutex};

use axum::http::HeaderValue;
use mokly_content_types::delivered_content_type;

use crate::assets::{File, Stylesheet};
use crate::backend::GraphDocuments;
use crate::error::{Result, ServerError};
use crate::validator::Fingerprint;

/// The validator record of one stylesheet route, shared by its readers.
pub(crate) type StylesheetSlot = Arc<Mutex<Option<StylesheetRecord>>>;

/// The fingerprint of the last delivered bytes and their entity tag.
pub(crate) struct StylesheetRecord {
    fingerprint: Fingerprint,
    etag: HeaderValue,
}

impl GraphDocuments {
    pub(crate) fn read_stylesheet(&self, route: &str) -> Result<Option<Stylesheet>> {
        let slot = {
            let mut files = self
                .stylesheets
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            if let Some(slot) = files.get(route) {
                slot.clone()
            } else if self.has_resource(route) {
                files.entry(route.to_owned()).or_default().clone()
            } else {
                return Ok(None);
            }
        };
        let Some(file) = self.read_resource(route)? else {
            return Ok(None);
        };
        let fingerprint = Fingerprint::of_bytes(&file.bytes);
        let mut current = slot.lock().unwrap_or_else(|error| error.into_inner());
        if let Some(record) = current.as_ref()
            && record.fingerprint == fingerprint
        {
            return Ok(Some(Stylesheet {
                file,
                etag: record.etag.clone(),
            }));
        }
        let stylesheet = Stylesheet::new(file)?;
        *current = Some(StylesheetRecord {
            fingerprint,
            etag: stylesheet.etag.clone(),
        });
        Ok(Some(stylesheet))
    }

    fn has_resource(&self, route: &str) -> bool {
        self.generation
            .resource_routes()
            .iter()
            .any(|known| known == route)
    }

    fn read_resource(&self, route: &str) -> Result<Option<File>> {
        match self.generation.resource(route) {
            Ok(bytes) => Ok(bytes.map(|bytes| File {
                bytes: bytes.into(),
                content_type: delivered_content_type(route),
            })),
            Err(source) => Err(ServerError::Render { source }),
        }
    }
}
