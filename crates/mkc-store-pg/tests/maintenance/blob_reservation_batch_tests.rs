//! Record the statement boundaries and row order that Postgres receives.

use std::cell::RefCell;
use std::thread_local;

use diesel::connection::{
    Instrumentation, InstrumentationEvent, SimpleConnection, set_default_instrumentation,
};
use diesel::dsl::sql;
use diesel::prelude::*;
use diesel::result::Error;
use diesel::sql_types::{self, BigInt, Nullable, Text};
use mkc_store_interface::store::Callback;
use uuid::Uuid;

use super::blob_reservation_fixtures::{blob, hash, insert_blob};
use super::fixtures::database;
use super::records::{file, validating_publication};

const ROWS: usize = 2_501;

thread_local! {
    static STATEMENTS: RefCell<Option<Vec<String>>> = const { RefCell::new(None) };
}

fn instrumentation() -> Option<Box<dyn Instrumentation>> {
    Some(Box::new(|event: InstrumentationEvent<'_>| {
        if let InstrumentationEvent::StartQuery { query, .. } = event {
            STATEMENTS.with_borrow_mut(|statements| {
                if let Some(statements) = statements {
                    statements.push(query.to_string());
                }
            });
        }
    }))
}

#[test]
fn project_blobs_caps_reads_at_one_thousand_hashes() {
    set_default_instrumentation(instrumentation).unwrap();
    let Some(db) = database() else { return };
    let project = validating_publication(&db).project_id;

    db.store
        .transaction(&mut Callback(&mut |queries| {
            for (count, expected) in [(1_000, 1), (1_001, 2)] {
                let hashes: Vec<_> = (0..count).map(hash).collect();
                STATEMENTS.with_borrow_mut(|value| *value = Some(Vec::new()));
                let result = queries.project_blobs(project, &hashes);
                let statements = STATEMENTS.with_borrow_mut(Option::take).unwrap();
                assert!(result?.is_empty());
                assert_eq!(
                    statements.len(),
                    expected,
                    "project_blobs read count for {count} missing hashes"
                );
            }
            Ok(())
        }))
        .unwrap();
}

#[derive(Debug, QueryableByName)]
struct InsertLogRow {
    #[diesel(sql_type = BigInt)]
    statement_number: i64,
    #[diesel(sql_type = sql_types::Uuid)]
    project_id: Uuid,
    #[diesel(sql_type = Text)]
    hash: String,
    #[diesel(sql_type = Nullable<Text>)]
    path: Option<String>,
}

impl InsertLogRow {
    fn key(&self) -> (Uuid, &str, Option<&str>) {
        (self.project_id, &self.hash, self.path.as_deref())
    }
}

#[test]
fn reserve_blobs_uses_bounded_statements_in_canonical_order_across_batches() {
    let Some(mut db) = database() else { return };
    let projects = [
        validating_publication(&db).project_id,
        validating_publication(&db).project_id,
    ];
    let input: Vec<_> = (0..ROWS)
        .map(|position| {
            let index = (73 * position) % ROWS;
            blob(projects[index % projects.len()], index)
        })
        .collect();
    db.connection
        .transaction::<_, Error, _>(|connection| {
            for row in input.iter().step_by(3) {
                let mut existing = row.clone();
                existing.key.incarnation =
                    Uuid::from_u128(row.key.incarnation.as_u128() + ROWS as u128);
                insert_blob(connection, &existing)?;
            }
            Ok(())
        })
        .unwrap();
    install_insert_log(&mut db.connection);

    db.store
        .transaction(&mut Callback(&mut |queries| queries.reserve_blobs(&input)))
        .unwrap();

    assert_insert_log(&mut db.connection, "reserve_blobs");
}

#[test]
fn insert_publication_files_uses_bounded_statements_in_canonical_order_across_batches() {
    let Some(mut db) = database() else { return };
    let owners = [validating_publication(&db), validating_publication(&db)];
    let blobs: Vec<_> = (0..4)
        .map(|index| blob(owners[index % owners.len()].project_id, index))
        .collect();
    for row in &blobs {
        insert_blob(&mut db.connection, row).unwrap();
    }
    let input: Vec<_> = (0..ROWS)
        .map(|position| {
            let index = (73 * position) % ROWS;
            file(
                &owners[index % owners.len()],
                &format!("assets/{index:04}.html"),
                &blobs[index % blobs.len()],
            )
        })
        .collect();
    install_insert_log(&mut db.connection);

    db.store
        .transaction(&mut Callback(&mut |queries| {
            queries.insert_publication_files(&input)
        }))
        .unwrap();

    assert_insert_log(&mut db.connection, "insert_publication_files");
}

fn install_insert_log(connection: &mut PgConnection) {
    connection
        .batch_execute(
            "CREATE SEQUENCE reservation_statements;
             CREATE SEQUENCE reservation_row_order;
             CREATE TABLE reservation_insert_log (
                 statement_number bigint NOT NULL,
                 ordinal bigint PRIMARY KEY,
                 project_id uuid NOT NULL,
                 hash text NOT NULL,
                 path text
             );
             CREATE FUNCTION log_reservation_statement() RETURNS trigger LANGUAGE plpgsql AS $$
             BEGIN
                 PERFORM nextval('reservation_statements');
                 RETURN NULL;
             END;
             $$;
             CREATE FUNCTION log_reservation_row() RETURNS trigger LANGUAGE plpgsql AS $$
             DECLARE
                 current_statement bigint := currval('reservation_statements');
                 current_row bigint := nextval('reservation_row_order');
             BEGIN
                 IF TG_TABLE_NAME = 'blobs' THEN
                     INSERT INTO reservation_insert_log
                     VALUES (current_statement, current_row, NEW.project_id, NEW.hash, NULL);
                 ELSE
                     INSERT INTO reservation_insert_log
                     VALUES (current_statement, current_row, NEW.project_id, NEW.blob_hash, NEW.path);
                 END IF;
                 RETURN NEW;
             END;
             $$;
             CREATE TRIGGER log_blob_statement BEFORE INSERT ON blobs
                 FOR EACH STATEMENT EXECUTE FUNCTION log_reservation_statement();
             CREATE TRIGGER log_file_statement BEFORE INSERT ON publication_files
                 FOR EACH STATEMENT EXECUTE FUNCTION log_reservation_statement();
             CREATE TRIGGER log_blob_row BEFORE INSERT ON blobs
                 FOR EACH ROW EXECUTE FUNCTION log_reservation_row();
             CREATE TRIGGER log_file_row BEFORE INSERT ON publication_files
                 FOR EACH ROW EXECUTE FUNCTION log_reservation_row();",
        )
        .unwrap();
}

fn assert_insert_log(connection: &mut PgConnection, operation: &str) {
    let rows = diesel::sql_query(
        "SELECT statement_number, project_id, hash, path FROM reservation_insert_log ORDER BY ordinal",
    )
    .load::<InsertLogRow>(connection)
    .unwrap();
    assert_eq!(rows.len(), ROWS, "{operation} must log each input row");
    let sizes: Vec<_> = rows
        .chunk_by(|left, right| left.statement_number == right.statement_number)
        .map(<[_]>::len)
        .collect();
    assert!(
        sizes.iter().all(|&size| size <= 1_000),
        "{operation} exceeded 1,000 rows per statement: {sizes:?}"
    );
    let statement_count = diesel::select(sql::<BigInt>(
        "(SELECT last_value FROM reservation_statements)",
    ))
    .get_result::<i64>(connection)
    .unwrap();
    assert_eq!(
        statement_count, 3,
        "{operation} must send exactly three insert statements"
    );
    assert_eq!(
        sizes.len(),
        3,
        "{operation} must send rows in each statement"
    );
    let out_of_order = rows.windows(2).find(|pair| pair[0].key() >= pair[1].key());
    assert!(
        out_of_order.is_none(),
        "{operation} must keep canonical row order across statements: {out_of_order:?}"
    );
}
