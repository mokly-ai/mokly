//! The link checks take the end of a sandbox from its record.

use mkc_store_interface::connect_socket::{LinkCheck, LinkRoute, TokenLink};
use uuid::Uuid;

use crate::fixture::{
    FIRST_LINK, PROJECT, REPLICA, SANDBOX, address, database, end_sandbox, link, now, read, time,
    write,
};

#[test]
fn a_link_whose_sandbox_record_ended_or_is_missing_counts_as_ended() {
    let (store, _schema) = database().expect("the connect store tests require Postgres");
    let store = store.as_ref();
    let route = |id| read(store, |q| q.find_connect_screen_route(id));
    write(store, |q| q.insert_connect_link(&link(FIRST_LINK, now())));
    assert!(
        write(store, |q| q.claim_connect_socket(
            FIRST_LINK,
            REPLICA,
            address(),
            now()
        ))
        .is_some()
    );
    assert_eq!(
        route(FIRST_LINK),
        Some(LinkRoute {
            replica_id: REPLICA,
            address: Some(address()),
        }),
        "the record runs"
    );
    let ended = time("2026-12-04T12:01:00Z");
    end_sandbox(store, SANDBOX, ended);
    assert_eq!(route(FIRST_LINK), None, "the record ended");
    assert_eq!(
        read(store, |q| q.check_connect_link(FIRST_LINK)).map(|check| check.ended),
        Some(true)
    );

    let orphan = Uuid::from_u128(11);
    let mut lone = link(Uuid::from_u128(12), now());
    lone.sandbox_id = orphan;
    write(store, |q| q.insert_connect_link(&lone));
    assert_eq!(
        read(store, |q| q.find_connect_token(&lone.token_hash)),
        Some(TokenLink {
            link_id: lone.id,
            sandbox_id: orphan,
            project_id: PROJECT,
            branch: "topic/work".into(),
            replaced: false,
            ended: true,
        }),
        "no record"
    );
    assert_eq!(
        read(store, |q| q.check_connect_link(lone.id)),
        Some(LinkCheck {
            replica_id: None,
            online_changed_at: now(),
            replaced: false,
            ended: true,
        })
    );
    assert_eq!(
        write(store, |q| q.claim_connect_socket(
            lone.id,
            REPLICA,
            address(),
            now()
        )),
        None
    );
    let mut swept = write(store, |q| q.end_sandbox_connect_links(ended));
    swept.sort();
    assert_eq!(swept, [FIRST_LINK, lone.id]);
}
