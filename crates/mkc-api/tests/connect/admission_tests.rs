//! Exchange admission counts valid version 1 bodies and every body of another version.

use mkc_api::connect::error::Error;

use super::fixture::{Harness, PEER, SANDBOX, body, now, time};

#[test]
fn peer_window_counts_valid_and_other_version_bodies_and_resets_at_sixty_seconds() {
    let Some(db) = Harness::new() else {
        return;
    };
    let issued = db.start(SANDBOX, 3);
    let valid = body(&issued.code);
    let mut empty_label = valid.clone();
    empty_label["machineLabel"] = "".into();
    let mut zero_version = valid.clone();
    zero_version["linkVersion"] = 0.into();
    for (sequence, invalid) in [(1, &empty_label), (2, &zero_version)] {
        let result = db.exchange_at(sequence, now(), invalid, PEER);
        assert!(
            matches!(result, Err(Error::InvalidInput)),
            "{sequence}: {:?}",
            result.err()
        );
    }
    assert_eq!(db.admission_window(PEER).map(|window| window.count), None);

    let mut future_version = valid.clone();
    future_version["linkVersion"] = 2.into();
    future_version.as_object_mut().unwrap().remove("platform");
    future_version["laterField"] = true.into();
    let result = db.exchange_at(3, now(), &future_version, PEER);
    assert!(
        matches!(result, Err(Error::UnsupportedLinkVersion)),
        "{:?}",
        result.err()
    );
    assert_eq!(
        db.admission_window(PEER).map(|window| window.count),
        Some(1)
    );

    for sequence in 11..30 {
        let result = db.exchange_at(sequence, now(), &body("unknown"), PEER);
        assert!(
            matches!(result, Err(Error::CodeRefused)),
            "{sequence}: {:?}",
            result.err()
        );
    }
    let result = db.exchange_at(30, now(), &valid, PEER);
    assert!(
        matches!(result, Err(Error::RateLimited(60))),
        "{:?}",
        result.err()
    );
    let result = db.exchange_at(31, now(), &future_version, PEER);
    assert!(
        matches!(result, Err(Error::RateLimited(60))),
        "{:?}",
        result.err()
    );

    let result = db.exchange_at(32, now(), &body("unknown"), "192.0.2.7");
    assert!(
        matches!(result, Err(Error::CodeRefused)),
        "{:?}",
        result.err()
    );
    let result = db.exchange_at(33, time("2026-12-04T12:00:59.500Z"), &valid, PEER);
    assert!(
        matches!(result, Err(Error::RateLimited(1))),
        "{:?}",
        result.err()
    );

    let reset = time("2026-12-04T12:01:00Z");
    let result = db.exchange_at(34, reset, &valid, PEER);
    assert_eq!(
        result.ok().map(|grant| grant.host_origin).as_deref(),
        Some("https://app.example.com")
    );
    assert_eq!(db.used_at(&issued.code), Some(reset));
    let window = db.admission_window(PEER).unwrap();
    assert_eq!(window.count, 1);
    assert_eq!(window.resets_at, time("2026-12-04T12:02:00Z"));
}
