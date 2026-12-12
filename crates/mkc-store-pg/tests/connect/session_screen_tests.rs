//! Postgres boundaries for session screen grants and replica routing.

use std::thread;
use std::time::{Duration, Instant};

use chrono::{DateTime, TimeDelta, Utc};
use diesel::dsl::sql;
use diesel::prelude::*;
use diesel::sql_types::{Bool, Integer, Timestamptz};
use mkc_db::schema::connect::connect_replicas;
use mkc_db::schema::screen_grants::screen_grants;
use mkc_domain::ids::UserId;
use mkc_store_interface::connect_socket::SessionScreenRoute;
use mkc_store_interface::screen_grants::ScreenGrant;
use mkc_store_interface::store::Store;
use mkc_store_interface::user::User;
use uuid::Uuid;

use crate::fixture::{
    FIRST_LINK, PROJECT, REPLICA, SANDBOX, SECOND_LINK, address, database,
    database_with_public_schema, end_sandbox, link, now, read, sandbox_branch, time, write,
};

#[test]
fn screen_grants_delete_only_on_valid_use_or_expiry() {
    let (db, store) = database_with_public_schema();
    let store = store.as_ref();
    let branch = sandbox_branch(SANDBOX);
    let user_id = insert_reader(store);
    let mut connection = PgConnection::establish(db.url()).unwrap();
    let database_now = database_time(&mut connection);
    let expired = database_now - TimeDelta::hours(1);
    let later = database_now + TimeDelta::hours(1);
    let fresh = "a".repeat(64);
    let expiring = "b".repeat(64);
    let retained = "c".repeat(64);
    let prunable = "d".repeat(64);
    assert_eq!(
        read(store, |q| q.screen_branch_project(branch)),
        Some(PROJECT)
    );
    assert_eq!(read(store, |q| q.screen_branch_project(Uuid::nil())), None);
    for (digest, expires_at) in [
        (&fresh, later),
        (&expiring, expired),
        (&retained, later),
        (&prunable, expired),
    ] {
        write(store, |q| {
            q.insert_screen_grant(&ScreenGrant {
                digest: digest.to_owned(),
                branch_id: branch,
                user_id,
                expires_at,
            })
        });
    }

    let consume = |digest: &str, branch| write(store, |q| q.consume_screen_grant(digest, branch));
    let outcomes = [
        consume(&fresh, Uuid::nil()),
        consume(&fresh, branch),
        consume(&fresh, branch),
        consume(&expiring, branch),
    ];
    write(store, |q| q.prune_screen_grants(database_now));
    let remaining = screen_grants::table
        .select(screen_grants::digest)
        .order(screen_grants::digest)
        .load::<String>(&mut connection)
        .unwrap();
    assert_eq!(outcomes, [None, Some(user_id), None, None]);
    assert_eq!(remaining, [retained]);
}

#[test]
fn screen_grant_expires_while_consumption_waits_for_its_row_lock() {
    let (db, store) = database_with_public_schema();
    let store = store.as_ref();
    let branch = sandbox_branch(SANDBOX);
    let reader = insert_reader(store);
    let digest = "a".repeat(64);
    let mut observer = PgConnection::establish(db.url()).unwrap();
    let expires_at = database_time(&mut observer) + TimeDelta::hours(1);
    write(store, |q| {
        q.insert_screen_grant(&ScreenGrant {
            digest: digest.clone(),
            branch_id: branch,
            user_id: reader,
            expires_at,
        })
    });

    let consumed = thread::scope(|scope| {
        let worker = {
            let mut holder = PgConnection::establish(db.url()).unwrap();
            holder
                .transaction::<_, diesel::result::Error, _>(|holder| {
                    screen_grants::table
                        .find(&digest)
                        .select(screen_grants::digest)
                        .for_update()
                        .first::<String>(holder)?;
                    let pid = diesel::select(sql::<Integer>("pg_backend_pid()"))
                        .get_result::<i32>(holder)?;
                    let worker =
                        scope.spawn(|| write(store, |q| q.consume_screen_grant(&digest, branch)));
                    assert!(
                        waits_for_lock(&mut observer, pid)?,
                        "the consume statement did not wait on the holder"
                    );
                    diesel::update(screen_grants::table.find(&digest))
                        .set(screen_grants::expires_at.eq(sql::<Timestamptz>("clock_timestamp()")))
                        .execute(holder)?;
                    Ok(worker)
                })
                .unwrap()
        };
        worker.join().unwrap()
    });
    assert_eq!(
        consumed, None,
        "the grant expired before its row was deleted"
    );
    let remaining = screen_grants::table
        .find(&digest)
        .select(screen_grants::digest)
        .first::<String>(&mut observer)
        .optional()
        .unwrap();
    assert_eq!(remaining, None);
}

fn insert_reader(store: &dyn Store) -> UserId {
    let id = UserId(Uuid::from_u128(8));
    write(store, |q| {
        q.insert_user(&User {
            id,
            email: "reader@example.test".into(),
            name: "Reader".into(),
            created_at: now(),
        })
    });
    id
}

fn database_time(connection: &mut PgConnection) -> DateTime<Utc> {
    diesel::select(sql::<Timestamptz>("clock_timestamp()"))
        .get_result(connection)
        .unwrap()
}

#[derive(QueryableByName)]
struct Waiting {
    #[diesel(sql_type = Bool)]
    waiting: bool,
}

fn waits_for_lock(connection: &mut PgConnection, holder: i32) -> QueryResult<bool> {
    let deadline = Instant::now() + Duration::from_secs(10);
    while Instant::now() < deadline {
        let waiting = diesel::sql_query(
            "SELECT EXISTS (SELECT 1 FROM pg_stat_activity
             WHERE $1 = ANY(pg_blocking_pids(pid))) AS waiting",
        )
        .bind::<Integer, _>(holder)
        .get_result::<Waiting>(connection)?;
        if waiting.waiting {
            return Ok(true);
        }
        thread::yield_now();
    }
    Ok(false)
}

#[test]
fn session_screen_route_requires_current_sandbox_link_and_fresh_replica() {
    let (store, schema) = database().expect("the session route tests require Postgres");
    let store = store.as_ref();
    let branch = sandbox_branch(SANDBOX);
    let cutoff = now();
    let fresh = time("2026-12-04T12:00:01Z");
    let route = || read(store, |q| q.find_session_screen_route(branch, cutoff));

    write(store, |q| q.insert_connect_link(&link(FIRST_LINK, cutoff)));
    let offline = route();
    write(store, |q| {
        q.claim_connect_socket(FIRST_LINK, REPLICA, address(), fresh)
    });
    let online = route();

    let mut connection = PgConnection::establish(schema.scoped_url()).unwrap();
    diesel::update(connect_replicas::table.find(REPLICA))
        .set(connect_replicas::heartbeat_at.eq(cutoff))
        .execute(&mut connection)
        .unwrap();
    let stale = route();
    write(store, |q| {
        q.heartbeat_connect_replica(REPLICA, address(), fresh)
    });
    assert!(write(store, |q| q.replace_connect_link(SANDBOX, fresh)));
    let replaced = route();
    write(store, |q| q.insert_connect_link(&link(SECOND_LINK, fresh)));
    write(store, |q| {
        q.claim_connect_socket(SECOND_LINK, REPLICA, address(), fresh)
    });
    let replacement = route();
    assert!(write(store, |q| q.pause_agent_branch_sandbox(
        SANDBOX,
        fresh,
        Uuid::from_u128(701)
    )));
    let paused = route();
    end_sandbox(store, SANDBOX, fresh);
    let ended = route();

    assert_eq!(
        (offline, online, stale, replaced, replacement, paused, ended),
        (
            None,
            Some(SessionScreenRoute {
                link_id: FIRST_LINK,
                address: address()
            }),
            None,
            None,
            Some(SessionScreenRoute {
                link_id: SECOND_LINK,
                address: address()
            }),
            None,
            None,
        )
    );
}
