//! Each pass over an authored file reads the live bytes and keeps their validators.

use std::io::Read;
use std::sync::{Arc, Mutex, MutexGuard};

use axum::http::HeaderValue;

use crate::asset_file::{
    AtOffset, CaptureWriter, GzipMetadata, TagWriter, gzip_copy, gzip_metadata,
};
use crate::asset_streams::AssetVersion;
use crate::error::{Result, ServerError};
use crate::file_pass::FilePass;
use crate::json_delivery::Gzip;
use crate::public_read::{OpenedFile, PublicReader};
use crate::validator::Fingerprint;

pub(crate) type RecordSlot = Arc<Mutex<Option<Arc<AuthoredRecord>>>>;

/// The live file of a reached authored route, and the record of the version last read.
#[derive(Clone)]
pub(crate) struct AuthoredFile {
    pub(crate) record: RecordSlot,
    pub(crate) path: String,
    pub(crate) reader: Arc<dyn PublicReader>,
}

/// The identity and gzip validators of one version. No file lives in this record.
pub(crate) struct AuthoredRecord {
    pub(crate) version: Fingerprint,
    pub(crate) etag: HeaderValue,
    gzip: Mutex<Option<GzipMetadata>>,
}

impl AuthoredFile {
    /// Bring the record up to date with the live bytes, without a copy of them. A change that
    /// keeps the length needs a second read, which hashes the version that it reads.
    pub(crate) fn validate(&self, pass: &FilePass) -> Result<Option<Arc<AuthoredRecord>>> {
        let mut current = self.lock();
        let Some(source) = self.open(&mut current) else {
            return Ok(None);
        };
        let hash = is_new_length(&current, &source);
        let Some((version, tag)) = digest(source, hash, pass)? else {
            return Ok(None);
        };
        if let Some(record) = known(&current, &version) {
            return Ok(Some(record));
        }
        if let Some(etag) = tag {
            return Ok(Some(install(&mut current, version, etag)));
        }
        let Some(source) = self.open(&mut current) else {
            return Ok(None);
        };
        let Some((version, tag)) = digest(source, true, pass)? else {
            return Ok(None);
        };
        let etag = tag.ok_or(ServerError::InvalidAssets)?;
        Ok(Some(install(&mut current, version, etag)))
    }

    /// Copy the live bytes for one response, with the record of exactly these bytes.
    pub(crate) fn capture(
        &self,
        pass: &FilePass,
    ) -> Result<Option<(OpenedFile, Arc<AuthoredRecord>)>> {
        let mut current = self.lock();
        let Some(source) = self.open(&mut current) else {
            return Ok(None);
        };
        let mut output = CaptureWriter::new(is_new_length(&current, &source))?;
        let mut input = source.file.take(source.length);
        let Some(version) = pass.run(&mut input, &mut output)? else {
            return Ok(None);
        };
        let (copy, tag) = output.finish(source.content_type)?;
        if let Some(record) = known(&current, &version) {
            return Ok(Some((copy, record)));
        }
        let etag = match tag {
            Some(etag) => etag,
            None => {
                let mut writer = TagWriter::new(true);
                if pass
                    .run(&mut AtOffset::new(&copy, 0), &mut writer)?
                    .is_none()
                {
                    return Ok(None);
                }
                writer.finish()?.ok_or(ServerError::InvalidAssets)?
            }
        };
        Ok(Some((copy, install(&mut current, version, etag))))
    }

    /// Describe the gzip form of `record`. The first call encodes the live file into no copy. A
    /// file that changed since the record gets the metadata of its new bytes, unrecorded.
    pub(crate) fn gzip(
        &self,
        record: &AuthoredRecord,
        pass: &FilePass,
    ) -> Result<Option<GzipMetadata>> {
        let mut recorded = record.lock();
        if recorded.is_some() {
            return Ok(recorded.clone());
        }
        let Some(source) = self.reader.open(&self.path) else {
            return Ok(None);
        };
        let Some((version, metadata)) = gzip_metadata(source, pass)? else {
            return Ok(None);
        };
        if version == record.version {
            *recorded = Some(metadata.clone());
        }
        Ok(Some(metadata))
    }

    fn lock(&self) -> MutexGuard<'_, Option<Arc<AuthoredRecord>>> {
        self.record
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }

    /// Open the live file, and forget the record of a file that is gone.
    fn open(&self, current: &mut Option<Arc<AuthoredRecord>>) -> Option<OpenedFile> {
        let source = self.reader.open(&self.path);
        if source.is_none() {
            *current = None;
        }
        source
    }
}

fn is_new_length(current: &Option<Arc<AuthoredRecord>>, source: &OpenedFile) -> bool {
    current
        .as_ref()
        .is_none_or(|record| record.version.length != source.length)
}

fn known(
    current: &Option<Arc<AuthoredRecord>>,
    version: &Fingerprint,
) -> Option<Arc<AuthoredRecord>> {
    current
        .as_ref()
        .filter(|record| record.version == *version)
        .cloned()
}

fn install(
    current: &mut Option<Arc<AuthoredRecord>>,
    version: Fingerprint,
    etag: HeaderValue,
) -> Arc<AuthoredRecord> {
    current
        .insert(Arc::new(AuthoredRecord {
            version,
            etag,
            gzip: Mutex::default(),
        }))
        .clone()
}

fn digest(
    source: OpenedFile,
    hash: bool,
    pass: &FilePass,
) -> Result<Option<(Fingerprint, Option<HeaderValue>)>> {
    let mut writer = TagWriter::new(hash);
    let mut input = source.file.take(source.length);
    let Some(version) = pass.run(&mut input, &mut writer)? else {
        return Ok(None);
    };
    Ok(Some((version, writer.finish()?)))
}

impl AuthoredRecord {
    /// Encode one request's own gzip copy on a blocking thread, with no render worker.
    pub(crate) async fn gzip_copy(
        self: Arc<Self>,
        source: Arc<AssetVersion>,
        pass: FilePass,
    ) -> Option<Arc<AssetVersion>> {
        Gzip::default()
            .get(move || self.encode(&source.opened, &pass))
            .await
            .flatten()
    }

    fn encode(&self, source: &OpenedFile, pass: &FilePass) -> Result<Option<Arc<AssetVersion>>> {
        let known = {
            let mut recorded = self.lock();
            match recorded.as_ref() {
                Some(known) => known.clone(),
                None => {
                    let Some((file, metadata)) = gzip_copy(source, None, pass)? else {
                        return Ok(None);
                    };
                    *recorded = Some(metadata.clone());
                    return Ok(Some(Arc::new(AssetVersion::with_tag(file, metadata.etag))));
                }
            }
        };
        let copy = gzip_copy(source, Some(known), pass)?;
        Ok(copy.map(|(file, metadata)| Arc::new(AssetVersion::with_tag(file, metadata.etag))))
    }

    fn lock(&self) -> MutexGuard<'_, Option<GzipMetadata>> {
        self.gzip.lock().unwrap_or_else(|error| error.into_inner())
    }
}
