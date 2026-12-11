//! Keep a dedicated test database connection running.

use tokio::task::JoinHandle;
use tokio_postgres::{Client, NoTls};

pub(super) struct Database {
    pub(super) client: Client,
    driver: JoinHandle<()>,
}

impl Database {
    pub(super) async fn connect(url: &str) -> Self {
        let (client, connection) = tokio_postgres::connect(url, NoTls).await.unwrap();
        let driver = tokio::spawn(async move { connection.await.unwrap() });
        Self { client, driver }
    }
}

impl Drop for Database {
    fn drop(&mut self) {
        self.driver.abort();
    }
}
