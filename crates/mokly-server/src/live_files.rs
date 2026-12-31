//! Immutable browser files and revalidating link tables.

use axum::body::Bytes;
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::Response;

use crate::assets::File;
use crate::error::Result;
use crate::json_delivery::{self, Gzip, JsonBody};
use crate::{response, validator};

/// One file with a validator for each available content coding.
pub struct LiveFile {
    file: File,
    etag: HeaderValue,
    gzip: Gzip<(Bytes, HeaderValue)>,
}

impl LiveFile {
    pub(crate) fn new(bytes: Bytes, content_type: String) -> Result<Self> {
        Ok(Self {
            etag: validator::bytes(&bytes)?,
            file: File {
                bytes,
                content_type,
            },
            gzip: Gzip::default(),
        })
    }

    pub(crate) async fn response(&self, headers: &HeaderMap) -> Response {
        let mime = &self.file.content_type;
        if response::is_json(mime) {
            let body = JsonBody::Whole(self.file.bytes.clone());
            let encoded = if json_delivery::accepts_gzip(headers) {
                let body = body.clone();
                self.gzip
                    .get(move || {
                        let bytes = body.compress()?;
                        let etag = validator::bytes(&bytes)?;
                        Ok((bytes, etag))
                    })
                    .await
            } else {
                None
            };
            let (bytes, etag) = match encoded {
                Some((bytes, tag)) => (Some(bytes), tag),
                None => (None, self.etag.clone()),
            };
            let mut result = validator::deliver(headers, etag, mime, || body.response(bytes));
            json_delivery::vary(&mut result);
            return result;
        }
        validator::deliver(headers, self.etag.clone(), mime, || {
            response::bytes(StatusCode::OK, mime, self.file.bytes.clone())
        })
    }
}
