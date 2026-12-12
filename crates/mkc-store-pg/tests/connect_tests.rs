//! Postgres code locking, one-use updates and current link state.

#![allow(clippy::unwrap_used, clippy::expect_used)]

use diesel::prelude::*;
use diesel::sql_types::{Integer, Nullable, Text};
use mkc_db::schema::connect::connect_codes;
use mkc_store_interface::connect_link::{LinkState, ServeSource, ServeState};
use mkc_store_interface::store::Callback;

#[path = "connect/fixture.rs"]
mod fixture;
#[path = "connect/listener_tests.rs"]
mod listener_tests;
#[path = "connect/release_tests.rs"]
mod release_tests;
#[path = "connect/session_screen_tests.rs"]
mod session_screen_tests;

use fixture::{FIRST_LINK, REPLICA, SANDBOX, SECOND_LINK, code, database, link, now, time};

#[test]
fn reading_a_code_holds_its_row_lock_until_transaction_end() {
    let Some((store, schema)) = database() else {
        return;
    };
    let record = code('a', time("2026-12-04T12:10:00Z"));
    store
        .transaction(&mut Callback(&mut |queries| {
            queries.insert_connect_code(&record)
        }))
        .unwrap();

    let mut observer = PgConnection::establish(schema.scoped_url()).unwrap();
    let mut unlocked_code = || {
        connect_codes::table
            .find(&record.code_hash)
            .select(connect_codes::code_hash)
            .for_update()
            .skip_locked()
            .first::<String>(&mut observer)
            .optional()
            .unwrap()
    };
    store
        .transaction(&mut Callback(&mut |queries| {
            let locked = queries.connect_code(&record.code_hash)?;
            assert_eq!(locked, Some(record.clone()));
            let observed = unlocked_code();
            assert_eq!(observed, None, "a second connection can lock the code");
            Ok(())
        }))
        .unwrap();
    assert_eq!(unlocked_code(), Some("a".repeat(64)));
}

#[test]
fn consumption_changes_only_an_unused_code_before_its_deadline() {
    let Some((store, _schema)) = database() else {
        return;
    };
    let deadline = time("2026-12-04T12:10:00Z");
    let fresh = code('a', deadline);
    let expired = code('b', deadline);
    let before = time("2026-12-04T12:09:59Z");
    store
        .transaction(&mut Callback(&mut |queries| {
            queries.insert_connect_code(&fresh)?;
            queries.insert_connect_code(&expired)?;
            for (name, digest, at, expected) in [
                ("first use", &fresh.code_hash, before, true),
                ("used", &fresh.code_hash, before, false),
                ("expired", &expired.code_hash, deadline, false),
                ("unknown", &"c".repeat(64), before, false),
            ] {
                assert_eq!(
                    queries.consume_connect_code(digest, at)?,
                    expected,
                    "{name}"
                );
            }
            let used = queries.connect_code(&fresh.code_hash)?.unwrap();
            let unused = queries.connect_code(&expired.code_hash)?.unwrap();
            assert_eq!((used.used_at, unused.used_at), (Some(before), None));
            Ok(())
        }))
        .unwrap();
}

#[test]
fn current_link_starts_offline_and_moves_to_the_replacement() {
    let Some((store, _schema)) = database() else {
        return;
    };
    let replaced = time("2026-12-04T12:02:00Z");
    let initial = LinkState {
        link_id: FIRST_LINK,
        created_at: now(),
        online: false,
        replica_id: None,
        online_changed_at: now(),
        serve: None,
        checkout_branch: Some("topic/work".into()),
        goodbye_at: None,
        ended_at: None,
    };
    store
        .transaction(&mut Callback(&mut |queries| {
            assert_eq!(queries.connect_link_state(SANDBOX)?, None);
            assert!(!queries.replace_connect_link(SANDBOX, now())?);
            queries.insert_connect_link(&link(FIRST_LINK, now()))?;
            assert_eq!(queries.connect_link_state(SANDBOX)?, Some(initial.clone()));
            assert!(queries.replace_connect_link(SANDBOX, replaced)?);
            assert_eq!(queries.connect_link_state(SANDBOX)?, None);
            queries.insert_connect_link(&link(SECOND_LINK, replaced))?;
            assert_eq!(
                queries.connect_link_state(SANDBOX)?,
                Some(LinkState {
                    link_id: SECOND_LINK,
                    created_at: replaced,
                    online_changed_at: replaced,
                    ..initial.clone()
                })
            );
            Ok(())
        }))
        .unwrap();
}

fn write_link_status(
    connection: &mut PgConnection,
    (state, source, version, retry): (&str, Option<&str>, Option<&str>, Option<i32>),
) {
    diesel::sql_query(
        "INSERT INTO connect_replicas (id, heartbeat_at) VALUES ($1, '2026-12-04T12:01:00Z')
         ON CONFLICT (id) DO NOTHING",
    )
    .bind::<diesel::sql_types::Uuid, _>(REPLICA)
    .execute(connection)
    .unwrap();
    diesel::sql_query(
        "UPDATE connect_links SET online = true, replica_id = $1,
          online_changed_at = '2026-12-04T12:01:00Z', checkout_branch = NULL,
          goodbye_at = '2026-12-04T12:02:00Z', ended_at = '2026-12-04T12:03:00Z',
          serve_state = $2, serve_source = $3, serve_version = $4, serve_retry_seconds = $5
         WHERE id = $6",
    )
    .bind::<diesel::sql_types::Uuid, _>(REPLICA)
    .bind::<Text, _>(state)
    .bind::<Nullable<Text>, _>(source)
    .bind::<Nullable<Text>, _>(version)
    .bind::<Nullable<Integer>, _>(retry)
    .bind::<diesel::sql_types::Uuid, _>(FIRST_LINK)
    .execute(connection)
    .unwrap();
}

#[test]
fn current_link_maps_the_socket_status_to_typed_state() {
    let Some((store, schema)) = database() else {
        return;
    };
    store
        .transaction(&mut Callback(&mut |queries| {
            queries.insert_connect_link(&link(FIRST_LINK, now()))
        }))
        .unwrap();
    let mut connection = PgConnection::establish(schema.scoped_url()).unwrap();
    for (fields, serve) in [
        (
            ("ready", Some("checkout"), Some("1.2.3"), None),
            ServeState::Ready {
                source: ServeSource::Checkout,
                version: "1.2.3".into(),
            },
        ),
        (
            ("ready", Some("bundled"), Some("1.3.0"), None),
            ServeState::Ready {
                source: ServeSource::Bundled,
                version: "1.3.0".into(),
            },
        ),
        (
            ("stopped", None, None, Some(0)),
            ServeState::Stopped {
                retry_in_seconds: 0,
            },
        ),
        (("starting", None, None, None), ServeState::Starting),
    ] {
        write_link_status(&mut connection, fields);
        store
            .read(&mut Callback(&mut |queries| {
                assert_eq!(
                    queries.connect_link_state(SANDBOX)?,
                    Some(LinkState {
                        link_id: FIRST_LINK,
                        created_at: now(),
                        online: true,
                        replica_id: Some(REPLICA),
                        online_changed_at: time("2026-12-04T12:01:00Z"),
                        serve: Some(serve.clone()),
                        checkout_branch: None,
                        goodbye_at: Some(time("2026-12-04T12:02:00Z")),
                        ended_at: Some(time("2026-12-04T12:03:00Z")),
                    }),
                    "{fields:?}"
                );
                Ok(())
            }))
            .unwrap();
    }
}
