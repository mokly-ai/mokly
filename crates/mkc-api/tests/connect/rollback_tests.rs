//! Postgres rollback of an exchange that cannot consume its code.

use diesel::connection::SimpleConnection;
use mkc_api::connect::error::Error;
use uuid::Uuid;

use super::fixture::{Harness, PEER, SANDBOX, body, now, time};

#[test]
fn refused_exchange_rolls_back_link_replacement_and_insert() {
    let Some(db) = Harness::new() else {
        return;
    };
    let first = db.start(SANDBOX, 1);
    db.exchange_at(21, now(), &body(&first.code), PEER).unwrap();

    db.connection()
        .batch_execute(
            "CREATE FUNCTION suppress_connect_code_update() RETURNS trigger
             LANGUAGE plpgsql AS $$
             BEGIN
                 RETURN NULL;
             END;
             $$;
             CREATE TRIGGER suppress_connect_code_update
             BEFORE UPDATE ON connect_codes
             FOR EACH ROW EXECUTE FUNCTION suppress_connect_code_update();",
        )
        .unwrap();

    let second = db.start(SANDBOX, 2);
    let replacement_time = time("2026-12-04T12:01:00Z");
    let result = db.exchange_at(22, replacement_time, &body(&second.code), PEER);
    assert!(
        matches!(result, Err(Error::CodeRefused)),
        "{:?}",
        result.err()
    );

    let first_link = Uuid::from_u128(21);
    assert_eq!(
        db.current_link(SANDBOX).map(|link| link.link_id),
        Some(first_link)
    );
    let links: Vec<_> = db
        .stored_links()
        .into_iter()
        .map(|link| (link.id, link.replaced_at))
        .collect();
    assert_eq!(links, [(first_link, None)]);
    assert_eq!(db.used_at(&second.code), None);
}
