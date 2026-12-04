//! Socket ownership, state writes and the replica sweeper in Postgres.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::connect::{connect_links, connect_replicas};
use mkc_store_interface::connect_link::{LinkState, ServeSource, ServeState};
use mkc_store_interface::connect_socket::{FinalSocketStatus, LinkCheck, SocketClaim, TokenLink};
use uuid::Uuid;

use crate::fixture::{
    FIRST_LINK, PROJECT, REPLICA, SANDBOX, SECOND_LINK, database, end, link, now, read, time, write,
};

#[path = "heartbeat_tests.rs"]
mod heartbeat_tests;

#[test]
fn socket_queries_fence_claims_write_status_and_read_lifecycle_flags() {
    let (store, schema) = database().expect("the connect store tests require Postgres");
    let store = store.as_ref();
    let first = link(FIRST_LINK, now());
    write(store, |queries| queries.insert_connect_link(&first));
    let mut token = TokenLink {
        link_id: FIRST_LINK,
        sandbox_id: SANDBOX,
        project_id: PROJECT,
        branch: "topic/work".into(),
        replaced: false,
        ended: false,
    };
    assert_eq!(read(store, |q| q.find_connect_token(&"b".repeat(64))), None);
    assert_eq!(
        read(store, |q| q.find_connect_token(&first.token_hash)),
        Some(token.clone())
    );

    let claim_at = time("2026-12-04T12:01:00.123456789Z");
    let first_claim = write(store, |q| {
        q.claim_connect_socket(FIRST_LINK, REPLICA, claim_at)
    });
    assert_eq!(first_claim, Some(time("2026-12-04T12:01:00.123456Z")));
    let second_claim = write(store, |q| {
        q.claim_connect_socket(FIRST_LINK, REPLICA, claim_at)
    });
    let since = time("2026-12-04T12:01:00.123457Z");
    assert_eq!(second_claim, Some(since));
    let claim = SocketClaim {
        link_id: FIRST_LINK,
        replica_id: REPLICA,
        since,
    };
    assert_eq!(
        read(store, |q| q.check_connect_link(FIRST_LINK)),
        Some(LinkCheck {
            replica_id: Some(REPLICA),
            online_changed_at: since,
            replaced: false,
            ended: false,
        })
    );
    assert!(write(store, |q| q
        .record_connect_serve(claim, &ServeState::Starting)));
    assert!(write(store, |q| q
        .record_connect_branch(claim, Some("topic/current"))));
    let old = SocketClaim {
        since: first_claim.unwrap(),
        ..claim
    };
    let other_replica = SocketClaim {
        replica_id: SANDBOX,
        ..claim
    };
    assert!(!write(store, |q| {
        q.record_connect_serve(
            old,
            &ServeState::Stopped {
                retry_in_seconds: 86,
            },
        )
    }));
    assert!(!write(store, |q| {
        q.record_connect_branch(other_replica, Some("topic/stale"))
    }));
    let stored = read(store, |q| q.connect_link_state(SANDBOX)).unwrap();
    assert_eq!(
        (stored.serve, stored.checkout_branch.as_deref()),
        (Some(ServeState::Starting), Some("topic/current")),
        "a stale claim cannot change serve or branch",
    );
    let offline = time("2026-12-04T12:02:00Z");
    let status = FinalSocketStatus::default();
    let release = |claim| write(store, |q| q.release_connect_socket(claim, offline, &status));
    assert!(!release(old));
    assert!(!release(other_replica));
    for state in [
        ServeState::Ready {
            source: ServeSource::Checkout,
            version: "1.2.3".into(),
        },
        ServeState::Stopped {
            retry_in_seconds: 12,
        },
        ServeState::Ready {
            source: ServeSource::Bundled,
            version: "2.1.0".into(),
        },
        ServeState::Starting,
    ] {
        assert!(write(store, |q| q.record_connect_serve(claim, &state)));
        assert_eq!(
            read(store, |q| q.connect_link_state(SANDBOX))
                .unwrap()
                .serve,
            Some(state)
        );
    }
    assert!(write(store, |q| q
        .record_connect_branch(claim, Some("topic/next"))));
    assert_eq!(
        read(store, |q| q.connect_link_state(SANDBOX))
            .unwrap()
            .checkout_branch
            .as_deref(),
        Some("topic/next")
    );
    assert!(write(store, |q| q.record_connect_branch(claim, None)));
    assert!(release(claim));
    assert_eq!(
        read(store, |q| q.check_connect_link(FIRST_LINK)),
        Some(LinkCheck {
            replica_id: None,
            online_changed_at: offline,
            replaced: false,
            ended: false,
        })
    );
    assert_eq!(
        read(store, |q| q.connect_link_state(SANDBOX))
            .unwrap()
            .goodbye_at,
        None
    );
    write(store, |q| q.record_connect_goodbye(FIRST_LINK, claim_at));
    write(store, |q| q.record_connect_goodbye(FIRST_LINK, offline));
    assert_eq!(
        read(store, |q| q.connect_link_state(SANDBOX)),
        Some(LinkState {
            link_id: FIRST_LINK,
            created_at: now(),
            online: false,
            replica_id: None,
            online_changed_at: offline,
            serve: Some(ServeState::Starting),
            checkout_branch: None,
            goodbye_at: first_claim,
            ended_at: None,
        })
    );

    assert!(write(store, |q| q.replace_connect_link(SANDBOX, offline)));
    token.replaced = true;
    assert_eq!(
        read(store, |q| q.find_connect_token(&first.token_hash)),
        Some(token.clone())
    );
    assert_eq!(
        write(store, |q| q
            .claim_connect_socket(FIRST_LINK, REPLICA, offline)),
        None
    );

    let second = link(SECOND_LINK, offline);
    write(store, |q| q.insert_connect_link(&second));
    end(
        &mut PgConnection::establish(schema.scoped_url()).unwrap(),
        SECOND_LINK,
        offline,
    );
    token.ended = true;
    assert_eq!(
        read(store, |q| q.find_connect_token(&first.token_hash)),
        Some(token)
    );
    assert_eq!(
        read(store, |q| q.find_connect_token(&second.token_hash)),
        Some(TokenLink {
            link_id: SECOND_LINK,
            sandbox_id: SANDBOX,
            project_id: PROJECT,
            branch: "topic/work".into(),
            replaced: false,
            ended: true,
        })
    );
    assert_eq!(
        read(store, |q| q.check_connect_link(FIRST_LINK)),
        Some(LinkCheck {
            replica_id: None,
            online_changed_at: offline,
            replaced: true,
            ended: true,
        })
    );
    assert_eq!(
        write(store, |q| q.claim_connect_socket(
            SECOND_LINK,
            REPLICA,
            offline
        )),
        None
    );
}

#[test]
fn replica_sweeps_at_the_heartbeat_boundary_and_ends_only_ended_sandboxes() {
    let (store, schema) = database().expect("the connect store tests require Postgres");
    let store = store.as_ref();
    let mut connection = PgConnection::establish(schema.scoped_url()).unwrap();
    let old = time("2026-12-04T12:00:30Z");
    let fresh = time("2026-12-04T12:00:31Z");
    let sweep_at = time("2026-12-04T12:02:00Z");
    let other_replica = Uuid::from_u128(7);
    let other_sandbox = Uuid::from_u128(8);
    let mut stale = link(Uuid::from_u128(9), now());
    stale.sandbox_id = other_sandbox;

    write(store, |q| q.insert_connect_link(&link(FIRST_LINK, now())));
    write(store, |q| q.insert_connect_link(&stale));
    assert_eq!(
        write(store, |q| q.claim_connect_socket(
            FIRST_LINK,
            other_replica,
            old
        )),
        Some(old)
    );
    assert_eq!(
        write(store, |q| q.claim_connect_socket(stale.id, REPLICA, old)),
        Some(old)
    );
    assert!(write(store, |q| q.replace_connect_link(SANDBOX, fresh)));
    write(store, |q| q.insert_connect_link(&link(SECOND_LINK, fresh)));
    end(&mut connection, SECOND_LINK, fresh);

    write(store, |q| q.heartbeat_connect_replica(other_replica, fresh));
    write(store, |q| q.heartbeat_connect_replica(other_replica, old));
    assert_eq!(
        connect_replicas::table
            .find(other_replica)
            .select(connect_replicas::heartbeat_at)
            .first::<DateTime<Utc>>(&mut connection)
            .unwrap(),
        fresh
    );
    assert_eq!(
        write(store, |q| q.sweep_stale_connect_links(old, sweep_at)),
        vec![stale.id]
    );
    assert_eq!(
        read(store, |q| q.check_connect_link(stale.id)),
        Some(LinkCheck {
            replica_id: None,
            online_changed_at: sweep_at,
            replaced: false,
            ended: false,
        })
    );
    assert_eq!(
        write(store, |q| q.end_sandbox_connect_links(sweep_at)),
        vec![FIRST_LINK]
    );
    let status = connect_links::table
        .find(FIRST_LINK)
        .select((
            connect_links::online,
            connect_links::replica_id,
            connect_links::ended_at,
        ))
        .first::<(bool, Option<Uuid>, Option<DateTime<Utc>>)>(&mut connection)
        .unwrap();
    assert_eq!(status, (true, Some(other_replica), Some(sweep_at)));
    assert_eq!(
        read(store, |q| q.connect_link_state(other_sandbox))
            .unwrap()
            .ended_at,
        None
    );
    assert_eq!(
        read(store, |q| q.connect_link_state(SANDBOX))
            .unwrap()
            .ended_at,
        Some(fresh)
    );
    assert_eq!(
        write(store, |q| q.end_sandbox_connect_links(sweep_at)),
        Vec::<Uuid>::new()
    );
}
