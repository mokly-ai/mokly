//! Exchange grants, atomic use and replacement scoped to one sandbox.

use std::sync::Barrier;
use std::thread;

use mkc_api::connect::error::Error;
use mkc_api::connect::service::{ConnectApi, SandboxStart};
use mkc_store_interface::connect_code::ConnectCode;
use uuid::Uuid;

use super::fixture::{Harness, PEER, PROJECT, SANDBOX, StoredLink, body, now, time};
use super::record_fixture::body_of;

#[test]
fn issued_code_creates_one_link_grant_and_persists_only_digests() {
    let Some(db) = Harness::new() else {
        return;
    };
    let seed = "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";
    let issued = db
        .service_with_seed(1, now(), seed.into())
        .create_code(&SandboxStart {
            sandbox_id: SANDBOX,
            project_id: PROJECT,
            branch: "topic/work".into(),
        })
        .unwrap();
    let code_hash = "c7c42e164f4a919977d8e105863a7ba5a6d68eb45f853a19b9a022cd420d0355";
    let expiry = time("2026-12-04T12:10:00Z");
    assert_eq!(issued.code, "ABEiM0RVZneImaq7zN3u_w");
    assert_eq!(issued.expires_at, expiry);
    assert_eq!(db.code_by_hash(&issued.code), None);

    let exchanged_at = time("2026-12-04T12:01:00Z");
    let grant = db
        .exchange_at(21, exchanged_at, &body(&issued.code), PEER)
        .unwrap();
    assert_eq!(
        grant.link_token,
        "AAAAAAAAAAAAAAAAAAAAFQAAAAAAAAAAAAAAAAAAABU"
    );
    assert_eq!(grant.link_url, "wss://api.example.com:8443/v1/connect/link");
    assert_eq!(grant.host_origin, "https://app.example.com");
    assert_eq!(
        grant.viewer_url,
        "https://app.example.com/acme/widgets/branches?branch=topic%2Fwork"
    );

    let reused = db.exchange_at(22, time("2026-12-04T12:02:00Z"), &body(&issued.code), PEER);
    assert!(
        matches!(reused, Err(Error::CodeRefused)),
        "{:?}",
        reused.err()
    );
    assert_eq!(
        db.code_by_hash(code_hash),
        Some(ConnectCode {
            code_hash: code_hash.into(),
            sandbox_id: SANDBOX,
            project_id: PROJECT,
            branch: "topic/work".into(),
            created_at: now(),
            expires_at: expiry,
            used_at: Some(exchanged_at),
        })
    );
    assert_eq!(
        db.stored_links(),
        vec![StoredLink {
            id: Uuid::from_u128(21),
            sandbox_id: SANDBOX,
            project_id: PROJECT.0,
            branch: "topic/work".into(),
            token_hash: "7389028ad9349a9b63e9a204d6b3d02e3409b0e61f13a294c800cbefdfb185d9".into(),
            link_version: 1,
            mokly_version: "1.2.3-rc.1+linux".into(),
            platform: "linux".into(),
            machine_label: "Builder".into(),
            checkout_id: "0123456789abcdef".into(),
            head_sha: "0123456789abcdef0123456789abcdef01234567".into(),
            created_at: exchanged_at,
            replaced_at: None,
            online: false,
            replica_id: None,
            online_changed_at: exchanged_at,
            serve_state: None,
            serve_source: None,
            serve_version: None,
            serve_retry_seconds: None,
            checkout_branch: Some("topic/work".into()),
            goodbye_at: None,
            ended_at: None,
        }]
    );
}

#[test]
fn concurrent_exchanges_of_one_code_commit_only_one_link() {
    let Some(db) = Harness::new() else {
        return;
    };
    let issued = db.start(SANDBOX, 1);
    let wire_body = serde_json::to_vec(&body(&issued.code)).unwrap();
    let exchanged_at = time("2026-12-04T12:01:00Z");
    let barrier = Barrier::new(2);
    let start = &barrier;
    let wire_body = wire_body.as_slice();
    let results = thread::scope(|scope| {
        let workers = [90, 91].map(|sequence| {
            let service = db.service(sequence, exchanged_at);
            scope.spawn(move || {
                start.wait();
                service.exchange(wire_body, PEER)
            })
        });
        workers.map(|worker| worker.join().unwrap())
    });
    assert_eq!(results.iter().filter(|result| result.is_ok()).count(), 1);
    assert_eq!(
        results
            .iter()
            .filter(|result| matches!(result, Err(Error::CodeRefused)))
            .count(),
        1,
        "{:?}",
        results
            .iter()
            .filter_map(|result| result.as_ref().err())
            .collect::<Vec<_>>()
    );
    assert_eq!(db.stored_links().len(), 1);
    assert_eq!(db.used_at(&issued.code), Some(exchanged_at));
}

#[test]
fn a_new_exchange_replaces_only_the_current_link_for_its_sandbox() {
    let Some(db) = Harness::new() else {
        return;
    };
    let other_sandbox = Uuid::from_u128(10);
    let first_at = time("2026-12-04T12:01:00Z");
    let replaced_at = time("2026-12-04T12:02:00Z");
    let first = db.start(SANDBOX, 1);
    let other = db.start(other_sandbox, 2);
    let next = db.start(SANDBOX, 3);
    db.exchange_at(21, first_at, &body(&first.code), PEER)
        .unwrap();
    db.exchange_at(22, first_at, &body_of(other_sandbox, &other.code), PEER)
        .unwrap();
    let result = db.exchange_at(23, replaced_at, &body(&next.code), PEER);
    assert_eq!(
        result.ok().map(|grant| grant.host_origin).as_deref(),
        Some("https://app.example.com")
    );

    let rows = db.stored_links();
    let replaced: Vec<_> = rows
        .iter()
        .map(|row| (row.id, row.sandbox_id, row.replaced_at))
        .collect();
    assert_eq!(
        replaced,
        [
            (Uuid::from_u128(21), SANDBOX, Some(replaced_at)),
            (Uuid::from_u128(22), other_sandbox, None),
            (Uuid::from_u128(23), SANDBOX, None),
        ]
    );
    assert_eq!(
        db.current_link(SANDBOX).map(|link| link.link_id),
        Some(Uuid::from_u128(23))
    );
    assert_eq!(
        db.current_link(other_sandbox).map(|link| link.link_id),
        Some(Uuid::from_u128(22))
    );
}
