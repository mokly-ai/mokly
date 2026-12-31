use super::LivePort;
use crate::runtime::TokioServer;

#[tokio::test]
async fn the_live_port_search_skips_the_busy_successor() {
    let busy = TokioServer::reserve(4174).unwrap();
    let busy_number = busy.address().port();
    let live = LivePort::reserve(busy_number - 1, false).unwrap();
    assert!(live.number() > busy_number);
}
