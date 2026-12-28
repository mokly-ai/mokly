//! Waits for real platform events.

use std::time::Duration;

use mokly_watch::event::Event;
use mokly_watch::observer::Observer;

/// The first event whose path ends with `suffix`.
pub async fn wait(observer: &dyn Observer, suffix: &str) -> Event {
    tokio::time::timeout(Duration::from_secs(15), async {
        loop {
            observer.changed().await;
            for event in observer.take() {
                let event = event.unwrap();
                if event.path.ends_with(suffix) {
                    return event;
                }
            }
        }
    })
    .await
    .unwrap()
}
