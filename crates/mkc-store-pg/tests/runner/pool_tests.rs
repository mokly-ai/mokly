//! The runner stores take their database sessions from the pool of the platform store.

use std::sync::Arc;

use diesel::prelude::*;
use diesel::sql_types::{BigInt, Text};
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_store_interface::store::Callback;
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use runner_receiver::protocol::ids::{RunnerId, StreamId};
use uuid::Uuid;

#[derive(QueryableByName)]
struct Sessions {
    #[diesel(sql_type = BigInt)]
    count: i64,
}

#[tokio::test]
async fn serial_platform_and_runner_calls_share_one_session() {
    let Some(schema) = ScratchSchema::create("runner_pool") else {
        return;
    };
    DieselMigrations.migrate(schema.scoped_url()).unwrap();
    let tagged_url = format!("{}&application_name={}", schema.scoped_url(), schema.name());
    let stores = PgStoreFactory {
        runtime: Arc::new(SystemRuntime),
    }
    .connect_stores(&tagged_url)
    .unwrap();
    stores.store.read(&mut Callback(&mut |_| Ok(()))).unwrap();
    let runner = RunnerId::new("pool-runner").unwrap();
    let stream = StreamId::new("pool").unwrap();
    let position = stores
        .runners
        .bind(Uuid::from_u128(1))
        .load_stream(&runner, &stream)
        .await
        .unwrap();
    assert_eq!(position.confirmed_through, None);

    let mut observer = PgConnection::establish(schema.scoped_url()).unwrap();
    let sessions = diesel::sql_query(
        "SELECT count(*) AS count FROM pg_stat_activity WHERE application_name = $1",
    )
    .bind::<Text, _>(schema.name())
    .get_result::<Sessions>(&mut observer)
    .unwrap();
    assert_eq!(sessions.count, 1);
}
