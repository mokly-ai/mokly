//! The cloud probe replaces each uploaded probe, and only that file.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::path::PathBuf;
use std::{env, fs, process};

use bytes::Bytes;
use mkc_domain::blob::{BlobHash, BlobKey};
use mkc_file_store_interface::stream::ByteRange;
use uuid::Uuid;

use crate::catalogue::{Catalogue, FileBody, FileFraming, PublishedCatalogue, Served};
use crate::frame_probe::{FrameProbe, PATH};
use crate::test_support::{catalogue, catalogue_indexing, read_body, request};

const CLOUD: &[u8] = b"/* the cloud frame probe */";

fn uploaded_etag() -> String {
    format!("W/\"{}\"", BlobHash::digest(PATH.as_bytes()))
}

/// The body must read the uploaded object: its stored key, whole, with no range.
fn assert_uploaded_body(body: Option<FileBody>) {
    let Some(FileBody::Storage(request)) = body else {
        panic!("expected the uploaded probe from storage")
    };
    let expected = BlobKey {
        hash: BlobHash::digest(PATH.as_bytes()),
        incarnation: Uuid::from_u128(9),
    };
    assert_eq!(request.key, expected);
    assert_eq!(request.length, PATH.len() as u64);
    assert_eq!(request.range, None);
}

fn cloud_etag() -> String {
    format!("W/\"{}\"", BlobHash::digest(CLOUD))
}

/// The storage mock panics when opened, so a passing GET proves that the
/// cloud probe never reads the uploaded object.
fn service(private: bool) -> PublishedCatalogue {
    let mut service = catalogue_indexing(private, true, false, &[PATH]);
    service.frame_probe = Some(FrameProbe::new(Bytes::from_static(CLOUD)));
    service
}

fn file(
    service: &PublishedCatalogue,
    path: &str,
) -> (
    u16,
    Option<FileBody>,
    FileFraming,
    String,
    &'static str,
    String,
) {
    match service.serve(request(path), &mut false).unwrap() {
        Served::File {
            status,
            body,
            framing,
            content_type,
            cache,
            etag,
        } => (status, body, framing, content_type, cache, etag),
        Served::Redirect { .. } => panic!("expected a file"),
    }
}

async fn ready(body: Option<FileBody>) -> Vec<u8> {
    let Some(FileBody::Ready(stream)) = body else {
        panic!("expected the cloud probe body")
    };
    read_body(stream.into_body()).await.unwrap()
}

#[tokio::test]
async fn the_probe_path_serves_the_cloud_probe_with_its_own_etag_and_length() {
    let service = service(false);
    let (status, body, framing, content_type, cache, etag) = file(&service, &format!("/{PATH}"));
    assert_eq!(status, 200);
    assert_eq!(framing, FileFraming::Full(CLOUD.len() as u64));
    assert_eq!(content_type, "text/javascript; charset=utf-8");
    assert_eq!(cache, "no-cache");
    assert_eq!(etag, cloud_etag());
    assert_eq!(ready(body).await, CLOUD);
}

#[tokio::test]
async fn conditional_requests_compare_with_the_cloud_probe() {
    let service = service(false);
    let mut fresh = request(&format!("/{PATH}"));
    fresh.if_none_match = Some(cloud_etag());
    let Served::File { status, body, .. } = service.serve(fresh, &mut false).unwrap() else {
        panic!("expected a file")
    };
    assert_eq!(status, 304);
    assert!(body.is_none());

    let mut stale = request(&format!("/{PATH}"));
    stale.if_none_match = Some(uploaded_etag());
    let Served::File {
        status, body, etag, ..
    } = service.serve(stale, &mut false).unwrap()
    else {
        panic!("expected a file")
    };
    assert_eq!(status, 200);
    assert_eq!(etag, cloud_etag());
    assert_eq!(ready(body).await, CLOUD);
}

#[tokio::test]
async fn a_range_selects_bytes_of_the_cloud_probe() {
    let service = service(false);
    let mut input = request(&format!("/{PATH}"));
    input.range = Some("bytes=3-8".into());
    let Served::File {
        status,
        body,
        framing,
        ..
    } = service.serve(input, &mut false).unwrap()
    else {
        panic!("expected a file")
    };
    assert_eq!(status, 206);
    assert_eq!(
        framing,
        FileFraming::Partial(ByteRange::new(3, 8, CLOUD.len() as u64).unwrap())
    );
    assert_eq!(ready(body).await, CLOUD[3..=8]);
}

#[tokio::test]
async fn a_private_publication_keeps_no_store_and_head_has_no_body() {
    let service = service(true);
    let (_, body, _, _, cache, etag) = file(&service, &format!("/{PATH}"));
    assert_eq!(cache, "no-store");
    assert_eq!(etag, cloud_etag());
    assert_eq!(ready(body).await, CLOUD);

    let mut head = request(&format!("/{PATH}"));
    head.head = true;
    let Served::File {
        status,
        body,
        framing,
        ..
    } = service.serve(head, &mut false).unwrap()
    else {
        panic!("expected a file")
    };
    assert_eq!((status, body.is_none()), (200, true));
    assert_eq!(framing, FileFraming::Full(CLOUD.len() as u64));
}

#[tokio::test]
async fn a_publication_without_the_probe_keeps_its_404() {
    let mut service = catalogue(false, true);
    service.frame_probe = Some(FrameProbe::new(Bytes::from_static(CLOUD)));
    let (status, body, ..) = file(&service, &format!("/{PATH}"));
    assert_eq!(status, 404);
    assert!(matches!(body, Some(FileBody::Storage(_))));
}

#[tokio::test]
async fn the_immutable_blob_url_and_an_unset_probe_keep_the_uploaded_bytes() {
    let blob = format!("/__blobs/{}/{PATH}", BlobHash::digest(PATH.as_bytes()));
    let mut with_probe = catalogue_indexing(false, true, false, &[PATH]);
    with_probe.frame_probe = Some(FrameProbe::new(Bytes::from_static(CLOUD)));
    let (status, body, framing, _, cache, etag) = file(&with_probe, &blob);
    assert_eq!(status, 200);
    assert_eq!(framing, FileFraming::Full(PATH.len() as u64));
    assert_eq!(cache, "public, max-age=31536000, immutable");
    assert_eq!(etag, uploaded_etag());
    assert_uploaded_body(body);

    let without = catalogue_indexing(false, true, false, &[PATH]);
    let (status, body, framing, _, _, etag) = file(&without, &format!("/{PATH}"));
    assert_eq!(status, 200);
    assert_eq!(framing, FileFraming::Full(PATH.len() as u64));
    assert_eq!(etag, uploaded_etag());
    assert_uploaded_body(body);
}

#[test]
fn load_falls_back_only_when_the_probe_is_optional() {
    let directory = env::temp_dir().join(format!("mkc-frame-probe-{}", process::id()));
    fs::create_dir_all(&directory).unwrap();
    let empty = directory.join("empty.js");
    let probe = directory.join("frame-probe.js");
    fs::write(&empty, b"").unwrap();
    fs::write(&probe, CLOUD).unwrap();
    let missing = PathBuf::from("/nonexistent/frame-probe.js");

    for path in [None, Some(empty.as_path()), Some(missing.as_path())] {
        assert!(FrameProbe::load(path, false).unwrap().is_none());
        assert!(FrameProbe::load(path, true).is_err());
    }
    for required in [false, true] {
        let loaded = FrameProbe::load(Some(&probe), required).unwrap().unwrap();
        assert_eq!(loaded.key().hash, BlobHash::digest(CLOUD));
        assert_eq!(loaded.size(), CLOUD.len() as i64);
    }
    fs::remove_dir_all(&directory).unwrap();
}
