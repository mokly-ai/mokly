//! `HttpServe` against local listeners: a read follows no redirect, and each
//! read ends at its limit on the paused clock of Tokio.

use std::time::Duration;

use mokly_mcp::serve::{HttpServe, ServeReader};
use tokio::task;
use tokio::time::{Instant, advance};

use super::listener::{Redirecting, Silent};

#[tokio::test]
async fn a_redirect_of_the_index_gives_its_status_after_one_request() {
    let serve = Redirecting::start();
    let read = HttpServe::new().unwrap().index(&serve.origin()).await;
    assert_eq!(
        read.map_err(|error| error.message()),
        Err("Serve answered 302 for its catalogue index.".to_owned())
    );
    assert_eq!(serve.requests(), 1);
}

#[tokio::test]
async fn a_redirect_of_a_document_gives_its_status_after_one_request() {
    let serve = Redirecting::start();
    let read = HttpServe::new()
        .unwrap()
        .document(&serve.origin(), &serve.url("/page/index.html"))
        .await;
    assert_eq!(read.map_err(|error| error.message()), Ok(302));
    assert_eq!(serve.requests(), 1);
}

#[tokio::test(start_paused = true)]
async fn an_index_read_without_an_answer_ends_at_30_seconds() {
    let serve = Silent::bind();
    let origin = serve.origin();
    let reader = HttpServe::new().unwrap();
    let start = Instant::now();
    let read = task::spawn(async move {
        let read = reader.index(&origin).await;
        read.map(|_| ()).map_err(|error| error.message())
    });
    task::yield_now().await;
    advance(Duration::from_millis(29_999)).await;
    assert!(
        !read.is_finished(),
        "the index read ended before 30 seconds"
    );
    let read = read.await.unwrap();
    assert_eq!(start.elapsed(), Duration::from_secs(30));
    assert_eq!(
        read,
        Err(format!(
            "Serve did not answer at {}: operation timed out.",
            serve.origin()
        ))
    );
}

#[tokio::test(start_paused = true)]
async fn a_document_read_without_an_answer_ends_at_180_seconds() {
    let serve = Silent::bind();
    let (origin, url) = (serve.origin(), serve.url("/page/index.html"));
    let reader = HttpServe::new().unwrap();
    let start = Instant::now();
    let read = task::spawn(async move {
        let read = reader.document(&origin, &url).await;
        read.map_err(|error| error.message())
    });
    task::yield_now().await;
    advance(Duration::from_millis(179_999)).await;
    assert!(
        !read.is_finished(),
        "the document read ended before 180 seconds"
    );
    let read = read.await.unwrap();
    assert_eq!(start.elapsed(), Duration::from_secs(180));
    assert_eq!(
        read,
        Err(format!(
            "Serve did not answer at {}: operation timed out.",
            serve.origin()
        ))
    );
}
