//! The jobs of one authored request. Only an answer with a body needs a private copy.

use std::sync::Arc;

use axum::http::header::IF_NONE_MATCH;
use axum::http::{HeaderMap, HeaderValue, Method};
use mokly_content_types::delivered_content_type;

use crate::asset_streams::{AssetVersion, SharedAsset};
use crate::authored_file::AuthoredFile;
use crate::backend::Documents;
use crate::error::Result;
use crate::file_pass::FilePass;
use crate::work::Workers;
use crate::{json_delivery, response, validator, work_job};

/// The method and headers of a request, which select a representation and may need no body.
#[derive(Default)]
pub struct RequestHead {
    /// GET or HEAD.
    pub method: Method,
    /// The client's validators and accepted codings.
    pub headers: HeaderMap,
}

impl RequestHead {
    fn may_need_no_body(&self) -> bool {
        self.method == Method::HEAD || self.headers.contains_key(IF_NONE_MATCH)
    }

    fn needs_no_body(&self, etag: &HeaderValue) -> bool {
        self.method == Method::HEAD || validator::matches_tag(&self.headers, etag)
    }
}

/// The headers that describe the identity or gzip form of one version. It holds no file.
pub(crate) struct Representation {
    pub(crate) etag: HeaderValue,
    pub(crate) length: u64,
    pub(crate) content_type: String,
    pub(crate) gzip: bool,
}

impl Representation {
    /// Describe a private copy.
    pub(crate) fn of(copy: &AssetVersion, gzip: bool) -> Self {
        Self {
            etag: copy.etag.clone(),
            length: copy.opened.length,
            content_type: copy.opened.content_type.clone(),
            gzip,
        }
    }
}

/// The selected representation of an authored file, with a copy only for a needed body.
pub struct AuthoredAnswer {
    pub(crate) representation: Representation,
    pub(crate) body: Option<SharedAsset>,
}

impl AuthoredAnswer {
    fn copy(version: Arc<AssetVersion>, gzip: bool) -> Self {
        Self {
            representation: Representation::of(&version, gzip),
            body: Some(SharedAsset {
                version,
                _capture: None,
            }),
        }
    }
}

impl Workers {
    /// Answer a request without a body from the live bytes alone. Copy them only for a body, in
    /// a read of its own, so that the tag describes exactly the sent bytes.
    pub(crate) async fn authored_delivery(
        &self,
        documents: Arc<dyn Documents>,
        path: String,
        head: RequestHead,
    ) -> Result<Option<AuthoredAnswer>> {
        let content_type = delivered_content_type(&path);
        let gzip = response::is_json(&content_type) && json_delivery::accepts_gzip(&head.headers);
        if head.may_need_no_body() {
            let described = self
                .describe(documents.clone(), path.clone(), content_type, gzip)
                .await?;
            let Some(representation) = described else {
                return Ok(None);
            };
            if head.needs_no_body(&representation.etag) {
                return Ok(Some(AuthoredAnswer {
                    representation,
                    body: None,
                }));
            }
        }
        let captured = self
            .authored_read(documents, path, |file, pass| file.capture(pass))
            .await?;
        let Some((copy, record)) = captured else {
            return Ok(None);
        };
        let copy = Arc::new(AssetVersion::with_tag(copy, record.etag.clone()));
        if gzip && let Some(encoded) = record.gzip_copy(copy.clone(), self.pass()).await {
            return Ok(Some(AuthoredAnswer::copy(encoded, true)));
        }
        Ok(Some(AuthoredAnswer::copy(copy, false)))
    }

    /// Describe the live file with no copy. The gzip encode takes no render worker.
    async fn describe(
        &self,
        documents: Arc<dyn Documents>,
        path: String,
        content_type: String,
        gzip: bool,
    ) -> Result<Option<Representation>> {
        let validated = self
            .authored_read(documents, path, |file, pass| {
                Ok(file.validate(pass)?.map(|record| (file, record)))
            })
            .await?;
        let Some((file, record)) = validated else {
            return Ok(None);
        };
        if !gzip {
            return Ok(Some(Representation {
                etag: record.etag.clone(),
                length: record.version.length,
                content_type,
                gzip,
            }));
        }
        let pass = self.pass();
        let encode = move || file.gzip(&record, &pass);
        let encoded = work_job::run((), self.printer(), encode).await?;
        Ok(encoded.map(|metadata| Representation {
            etag: metadata.etag,
            length: metadata.length,
            content_type,
            gzip,
        }))
    }

    /// Check public membership off the event loop and wait for the route before a worker.
    async fn authored_read<T: Send + 'static>(
        &self,
        documents: Arc<dyn Documents>,
        path: String,
        read: impl FnOnce(AuthoredFile, &FilePass) -> Result<Option<T>> + Send + 'static,
    ) -> Result<Option<T>> {
        let print = self.printer();
        let pass = self.pass();
        self.prepared_file_delivery(async move {
            let request = work_job::run((), print, move || Ok(documents.authored_request(path)));
            match request.await? {
                Some(request) => Ok(Some(request.admit(move |file| read(file, &pass)).await)),
                None => Ok(None),
            }
        })
        .await
    }

    /// The reader of each whole-file pass, which `Workers::stop` ends.
    fn pass(&self) -> FilePass {
        FilePass::new(self.closed.clone())
    }
}
