//! Canonical misses fill only their top-level id and splice the delivered revision.

use std::sync::Arc;

use axum::body::to_bytes;
use mokly_model::canonical;
use mokly_model::data::Props;
use mokly_model::detail_encoding::EncodeError;
use mokly_model::public_detail::EntryDetail;
use mokly_model::readers;
use mokly_model::review::ReviewEntryAddress;
use mokly_model::wire_props;
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

use crate::detail_encoding::{DetailEncoder, DetailEncoderMock, EncodedDetails};
use crate::detail_publication::PublicationKind;
use crate::error::{InternalError, ServerError};
use crate::snapshot::SnapshotFactory;

use self::read_checks::assert_reads_as;
use super::support::{generation, input, projector};

#[path = "../../../../mokly-model/tests/detail_files/read_checks.rs"]
mod read_checks;

#[tokio::test]
async fn a_miss_fills_only_the_top_level_id_and_preserves_nested_identity_text() {
    let snapshot = projector().create(generation(1, 0), input(7)).unwrap();
    let mut detail = (*snapshot.details["screen-0"]).clone();
    let props: Props = serde_json::from_value(json!({
        "detailId": "0".repeat(64),
        "revision": 123,
        "nested": {"😀": [-0.0, 1e16, {"detailId": "0".repeat(64)}], "\u{e000}": {}},
        "text": "café\n\t\\\"detailId\\\":\\\"0000000000000000000000000000000000000000000000000000000000000000\\\""
    })).unwrap();
    detail.before = Some(ReviewEntryAddress {
        path: "screen-0".into(),
        title: "Before café 😀".into(),
        props: Some(wire_props::encode(&props)),
        supplied_slots: None,
    });
    let original_before = detail.before.clone();
    let original_id = detail.detail_id.clone();
    let mut members = vec![Arc::new(detail)];
    let file = EncodedDetails
        .encode(&mut members, &snapshot.documents)
        .unwrap();
    let detail: &EntryDetail = &members[0];
    assert_eq!(detail.revision, Some(7));
    assert_eq!(detail.before, original_before);
    assert_ne!(
        detail.detail_id, original_id,
        "changed content must not trust its supplied id"
    );
    let wire: serde_json::Value = serde_json::from_slice(&file.bytes_at(0)).unwrap();
    assert_eq!(detail.detail_id, canonical::detail_id(&wire).unwrap());
    assert_reads_as(
        &readers::detail(std::str::from_utf8(&file.bytes_at(7)).unwrap()).unwrap(),
        &[detail],
    );
    for revision in [0, 10, u64::MAX] {
        let body = to_bytes(file.response(revision).into_body(), usize::MAX)
            .await
            .unwrap();
        let mut expected = wire.clone();
        expected["revision"] = json!(revision);
        assert_eq!(
            body.as_ref(),
            canonical::to_string(&expected).unwrap().as_bytes()
        );
    }
    let mut absent = snapshot.details["screen-0"].clone();
    Arc::make_mut(&mut absent).revision = None;
    let encoder = Unimock::new(
        DetailEncoderMock::encode
            .next_call(matching!(_, _))
            .answers(&|_, _, _| {
                Err(ServerError::Internal(InternalError::Detail {
                    source: EncodeError::Slots,
                }))
            }),
    );
    let mut recent = snapshot.recent_details.clone();
    let result = recent.publish(
        PublicationKind::Usage,
        &mut vec![absent],
        None,
        7,
        &encoder,
        &snapshot.documents,
    );
    assert!(
        matches!(
            result,
            Err(ServerError::Internal(InternalError::Detail {
                source: EncodeError::Slots
            }))
        ),
        "a record with a revision must not satisfy an absent-revision detail"
    );
}
