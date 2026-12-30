//! Each response reads one shared verified file at its own explicit byte offset.

use std::io::{self, ErrorKind, Read};
use std::sync::Arc;

use axum::body::{Body, Bytes};
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::response::Response;

use crate::asset_file::AtOffset;
use crate::asset_streams::SharedAsset;
use crate::authored_delivery::{AuthoredAnswer, Representation};
use crate::{json_delivery, response, validator};

trait AssetChunks: Send + Sync {
    fn read(&self, offset: u64) -> io::Result<Vec<u8>>;
}

/// Revalidate a generated asset or stream its bytes from independent offsets.
pub(crate) fn generated(asset: SharedAsset, headers: &HeaderMap) -> Response {
    let representation = Representation::of(&asset.version, false);
    respond(representation, headers, || stream(asset))
}

/// Revalidate an authored asset, stream its private copy, or send its headers alone.
pub(crate) fn authored(answer: AuthoredAnswer, headers: &HeaderMap) -> Response {
    let AuthoredAnswer {
        representation,
        body,
    } = answer;
    respond(representation, headers, || {
        body.map_or_else(Body::empty, stream)
    })
}

fn respond(
    representation: Representation,
    headers: &HeaderMap,
    body: impl FnOnce() -> Body,
) -> Response {
    let Representation {
        etag,
        length,
        content_type,
        gzip,
    } = representation;
    let mut response = validator::deliver(headers, etag, &content_type, || {
        let mut response = response::bytes(StatusCode::OK, &content_type, Bytes::new());
        response
            .headers_mut()
            .insert("content-length", HeaderValue::from(length));
        if gzip {
            json_delivery::mark_gzip(&mut response);
        }
        *response.body_mut() = body();
        response
    });
    if response::is_json(&content_type) {
        json_delivery::vary(&mut response);
    }
    response
}

fn stream(asset: SharedAsset) -> Body {
    let length = asset.version.opened.length;
    let reader: Arc<dyn AssetChunks> = Arc::new(asset);
    let chunks = async_stream::stream! {
        let mut offset = 0;
        while offset < length {
            let reader = reader.clone();
            let result = match tokio::task::spawn_blocking(move || reader.read(offset)).await {
                Ok(result) => result,
                Err(source) => Err(io::Error::other(source)),
            };
            match result {
                Ok(buffer) if buffer.is_empty() => break,
                Ok(buffer) => {
                    offset += buffer.len() as u64;
                    yield Ok::<_, io::Error>(Bytes::from(buffer));
                }
                Err(error) => { yield Err(error); break; }
            }
        }
    };
    Body::from_stream(chunks)
}

impl AssetChunks for SharedAsset {
    fn read(&self, offset: u64) -> io::Result<Vec<u8>> {
        let opened = &self.version.opened;
        let mut buffer = vec![0; (opened.length - offset).min(64 * 1024) as usize];
        let mut reader = AtOffset::new(opened, offset);
        loop {
            match reader.read(&mut buffer) {
                Ok(length) => {
                    buffer.truncate(length);
                    return Ok(buffer);
                }
                Err(error) if error.kind() == ErrorKind::Interrupted => continue,
                Err(error) => return Err(error),
            }
        }
    }
}
